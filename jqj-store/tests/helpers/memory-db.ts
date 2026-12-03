import { loadStoreSchema, type StoreSchema } from "./schema";

export interface DbError {
  message: string;
  code?: string;
  details: string | null;
  hint: string | null;
}

export interface QueryFilter {
  op: "eq" | "neq" | "in" | "lt" | "is" | "or" | "ilike";
  column: string;
  value: unknown;
}

export interface DbWrite {
  table: string;
  op: "insert" | "update" | "upsert" | "delete";
  payload: Row | Row[] | null;
  filters: QueryFilter[];
  matched: number;
}

type Row = Record<string, unknown>;
type FailWhen = (
  table: string,
  op: string,
  filters: QueryFilter[],
) => DbError | null;

interface QueryResult {
  data: unknown;
  error: DbError | null;
  count: number | null;
}

const ORDER_FK: Record<string, string> = {
  payments: "order_id",
  order_items: "order_id",
  order_refunds: "order_id",
  payment_refunds: "order_id",
};

let activeDb: MemoryDb | null = null;

export function setActiveDb(db: MemoryDb) {
  activeDb = db;
}

export function getActiveDb() {
  if (!activeDb) {
    throw new Error("Test Supabase client was not initialized");
  }
  return activeDb;
}

export function dbError(message: string, code?: string): DbError {
  return { message, code, details: null, hint: null };
}

function asDbError(error: unknown): DbError {
  if (
    error &&
    typeof error === "object" &&
    "message" in error &&
    typeof (error as { message?: unknown }).message === "string"
  ) {
    const record = error as {
      message: string;
      code?: unknown;
      details?: unknown;
      hint?: unknown;
    };
    return {
      message: record.message,
      code: typeof record.code === "string" ? record.code : undefined,
      details:
        record.details === null || typeof record.details === "string"
          ? record.details
          : null,
      hint:
        record.hint === null || typeof record.hint === "string"
          ? record.hint
          : null,
    };
  }
  if (error instanceof Error) {
    const code =
      "code" in error && typeof (error as { code?: unknown }).code === "string"
        ? (error as { code: string }).code
        : undefined;
    return { message: error.message, code, details: null, hint: null };
  }
  return dbError(String(error));
}

export class MemoryDb {
  readonly schema: StoreSchema;
  private readonly columns: Record<string, Set<string>>;
  private readonly rows: Record<string, Row[]>;
  readonly rpcCalls: { fn: string; args: Record<string, unknown> }[] = [];
  readonly writes: DbWrite[] = [];
  readonly limits: { table: string; count: number }[] = [];
  readonly orders: {
    table: string;
    column: string;
    referencedTable?: string;
  }[] = [];
  failWhen: FailWhen | null = null;
  duringCatalogLock: (() => Promise<void> | void) | null = null;
  private readonly catalogLocks = new Set<string>();

  constructor(schema: StoreSchema = loadStoreSchema()) {
    this.schema = schema;
    this.columns = Object.fromEntries(
      Object.entries(schema.tables).map(([table, cols]) => [
        table,
        new Set(cols),
      ]),
    );
    this.rows = Object.fromEntries(
      Object.keys(schema.tables).map((table) => [table, []]),
    );
  }

  rowsOf(table: string) {
    return this.requireTable(table);
  }

  seed(table: string, rows: Row[]) {
    const stored = this.requireTable(table);
    for (const row of rows) {
      this.assertKnownColumns(table, row);
      if (
        table === "orders" &&
        row.status != null &&
        !this.schema.orderStatuses.includes(String(row.status))
      ) {
        throw dbError(
          `new row for relation "orders" violates check constraint "orders_status_check"`,
          "23514",
        );
      }
      stored.push({ ...row });
    }
  }

  from(table: string) {
    return new Query(this, table);
  }

  async rpc(fn: string, args: Record<string, unknown> = {}) {
    this.rpcCalls.push({ fn, args });
    try {
      if (fn === "reserve_order_inventory") {
        return { data: await this.reserveOrder(args), error: null };
      }
      if (fn === "restore_order_inventory") {
        return { data: this.restoreOrder(args), error: null };
      }
      if (fn === "reserve_inventory") {
        this.applyStock(asItems(args.order_items), -1);
        return {
          data: [{ success: true, message: "Stock reserved" }],
          error: null,
        };
      }
      if (fn === "restore_inventory") {
        this.applyStock(asItems(args.order_items), 1);
        return {
          data: [{ success: true, message: "Stock restored" }],
          error: null,
        };
      }
      if (fn === "save_catalog_product") {
        await this.saveCatalogProduct(args);
        return { data: null, error: null };
      }
      if (fn === "create_catalog_product") {
        return { data: await this.createCatalogProduct(args), error: null };
      }
      if (fn === "delete_catalog_product") {
        await this.deleteCatalogProduct(args);
        return { data: null, error: null };
      }
      return {
        data: null,
        error: { message: `function ${fn} does not exist`, code: "42883" },
      };
    } catch (error) {
      // PostgREST returns RAISE EXCEPTION as a plain { message, code } object.
      // Postgres uses P0001 when the function does not set an error code.
      const message =
        error &&
        typeof error === "object" &&
        "message" in error &&
        typeof (error as { message?: unknown }).message === "string"
          ? (error as { message: string }).message
          : error instanceof Error
            ? error.message
            : String(error);
      const code =
        error &&
        typeof error === "object" &&
        "code" in error &&
        typeof error.code === "string"
          ? error.code
          : "P0001";
      return {
        data: null,
        error: { message, code },
      };
    }
  }

  requireTable(table: string) {
    const rows = this.rows[table];
    if (!rows || !this.columns[table]) {
      throw dbError(`relation "${table}" does not exist`, "42P01");
    }
    return rows;
  }

  assertKnownColumns(table: string, record: Row) {
    const columns = this.columns[table];
    for (const key of Object.keys(record)) {
      if (!columns.has(key)) {
        throw dbError(`column ${table}.${key} does not exist`, "42703");
      }
    }
  }

  private async reserveOrder(args: Record<string, unknown>) {
    const productIds = reservationProductIds(args);
    return this.withCatalogLocks(productIds, async () => {
      const order = this.orderForUpdate(args.p_order_id);
      if (!order) throw dbError("Order not found while reserving inventory");
      const snapshot = this.cloneTables([
        "products",
        "product_variants",
        "orders",
        "order_items",
      ]);
      try {
        const hasLines = (this.rows.order_items ?? []).some(
          (row) => row.order_id === order.id,
        );
        if (order.inventory_reserved === true) {
          if (!hasLines && args.p_lines != null) {
            this.insertOrderLines(String(order.id), args.p_lines);
          }
          if (this.duringCatalogLock) await this.duringCatalogLock();
          return [
            {
              success: true,
              already_reserved: true,
              message: "Inventory already reserved",
            },
          ];
        }
        this.applyStock(asItems(args.order_items), -1);
        if (args.p_lines != null) {
          this.insertOrderLines(String(order.id), args.p_lines);
        }
        order.inventory_reserved = true;
        if (this.duringCatalogLock) await this.duringCatalogLock();
        return [
          {
            success: true,
            already_reserved: false,
            message: "Inventory reserved",
          },
        ];
      } catch (error) {
        this.restoreTables(snapshot);
        throw error;
      }
    });
  }

  private restoreOrder(args: Record<string, unknown>) {
    const order = this.orderForUpdate(args.p_order_id);
    if (!order) throw dbError("Order not found while restoring inventory");
    if (order.inventory_reserved !== true) {
      return [
        {
          success: true,
          was_reserved: false,
          message: "Inventory already restored",
        },
      ];
    }
    this.applyStock(asItems(args.order_items), 1);
    order.inventory_reserved = false;
    return [
      { success: true, was_reserved: true, message: "Inventory restored" },
    ];
  }

  private orderForUpdate(orderId: unknown) {
    return this.rows.orders.find((row) => row.id === orderId);
  }

  private applyStock(items: StockItem[], direction: -1 | 1) {
    const products = this.rows.products ?? [];
    const variants = this.rows.product_variants ?? [];

    for (const item of items) {
      const product = products.find((row) => row.id === item.product_id);
      if (
        direction < 0 &&
        product &&
        (product.in_stock === false ||
          !this.quantityIsSellable(
            Number(product.stock_count ?? 0),
            product.tags,
          ))
      ) {
        throw dbError("Product stock unavailable");
      }
      if (item.variant_id) {
        const variant = variants.find((row) => row.id === item.variant_id);
        if (!variant)
          throw dbError("Variant not found while adjusting inventory");
        const next = Number(variant.stock_count) + direction * item.quantity;
        if (direction < 0 && (variant.stock_count == null || next < 0)) {
          throw dbError("Variant stock unavailable");
        }
      } else {
        const product = products.find((row) => row.id === item.product_id);
        if (!product)
          throw dbError("Product not found while adjusting inventory");
        const next = Number(product.stock_count) + direction * item.quantity;
        if (direction < 0 && (product.stock_count == null || next < 0)) {
          throw dbError("Product stock unavailable");
        }
      }
    }

    const touchedProducts = new Set<string>();
    for (const item of items) {
      if (item.variant_id) {
        const variant = variants.find((row) => row.id === item.variant_id);
        if (!variant) continue;
        variant.stock_count =
          Number(variant.stock_count) + direction * item.quantity;
        touchedProducts.add(String(item.product_id));
      } else {
        const product = products.find((row) => row.id === item.product_id);
        if (!product) continue;
        const next = Number(product.stock_count) + direction * item.quantity;
        product.stock_count = next;
        product.in_stock = this.quantityIsSellable(next, product.tags);
      }
    }

    for (const productId of touchedProducts) {
      const total = variants
        .filter((row) => row.product_id === productId)
        .reduce((sum, row) => sum + Number(row.stock_count ?? 0), 0);
      const product = products.find((row) => row.id === productId);
      if (!product) continue;
      product.stock_count = total;
      product.in_stock = this.quantityIsSellable(total, product.tags);
    }
  }

  private quantityIsSellable(stock: number, tags: unknown) {
    const blocked =
      Array.isArray(tags) &&
      tags.some((tag) => {
        const normalized = String(tag).trim().toLowerCase();
        return normalized === "unavailable" || normalized === "draft";
      });
    return stock > 0 && !blocked;
  }

  private async withCatalogLocks<T>(
    productIds: readonly string[],
    fn: () => Promise<T> | T,
  ): Promise<T> {
    const ids = [...new Set(productIds.filter((id) => id.length > 0))].sort();
    if (ids.some((id) => this.catalogLocks.has(id))) {
      throw dbError(
        "This product is being reserved by checkout and cannot be deleted.",
        "55P03",
      );
    }
    for (const id of ids) this.catalogLocks.add(id);
    try {
      return await fn();
    } finally {
      for (const id of ids) this.catalogLocks.delete(id);
    }
  }

  private cloneTables(tables: string[]) {
    return Object.fromEntries(
      tables.map((table) => [
        table,
        structuredClone(this.rows[table] ?? []) as Row[],
      ]),
    );
  }

  private restoreTables(snapshot: Record<string, Row[]>) {
    for (const [table, rows] of Object.entries(snapshot)) {
      const stored = this.rows[table];
      if (!stored) continue;
      stored.splice(0, stored.length, ...rows);
    }
  }

  private openHold(order: Row) {
    const status = String(order.status ?? "")
      .trim()
      .toLowerCase();
    return (
      order.inventory_reserved === true &&
      [
        "pending",
        "processing",
        "paid",
        "packed",
        "failed",
        "failed_fulfillment",
        "inventory_exception",
      ].includes(status)
    );
  }

  private variantIsHeld(variantId: string) {
    const orderIds = (this.rows.order_items ?? [])
      .filter((line) => line.variant_id === variantId)
      .map((line) => line.order_id);
    return (this.rows.orders ?? []).some(
      (order) => orderIds.includes(order.id) && this.openHold(order),
    );
  }

  private productIsHeld(productId: string) {
    const variantIds = new Set(
      (this.rows.product_variants ?? [])
        .filter((variant) => variant.product_id === productId)
        .map((variant) => variant.id),
    );
    const orderIds = (this.rows.order_items ?? [])
      .filter(
        (line) =>
          line.product_id === productId || variantIds.has(line.variant_id),
      )
      .map((line) => line.order_id);
    return (this.rows.orders ?? []).some(
      (order) => orderIds.includes(order.id) && this.openHold(order),
    );
  }

  private assertVariantSku(sku: unknown, ignore: Row | null) {
    if (typeof sku !== "string" || sku.length === 0) return;
    const clash = (this.rows.product_variants ?? []).some(
      (row) => row !== ignore && row.sku === sku,
    );
    if (clash) {
      throw dbError("duplicate key value violates unique constraint", "23505");
    }
  }

  private insertOrderLines(orderId: string, lines: unknown) {
    if (!Array.isArray(lines) || lines.length === 0) return;
    const failure = this.failWhen?.("order_items", "insert", []);
    if (failure) throw failure;
    const table = this.requireTable("order_items");
    for (const entry of lines) {
      const line = entry as Row;
      const record: Row = {
        id: crypto.randomUUID(),
        order_id: orderId,
        product_id: line.product_id ?? null,
        variant_id: line.variant_id ?? null,
        product_name: line.product_name ?? null,
        sku: line.sku ?? null,
        variant_size: line.variant_size ?? null,
        variant_material: line.variant_material ?? null,
        quantity: line.quantity,
        price_at_purchase: line.price_at_purchase,
        line_item_meta: line.line_item_meta ?? {},
      };
      this.assertKnownColumns("order_items", record);
      table.push(record);
    }
  }

  private async saveCatalogProduct(args: Record<string, unknown>) {
    const id = String(args.p_product_id ?? "");
    const patch = (args.p_patch ?? {}) as Row;
    const variants = Array.isArray(args.p_variants) ? args.p_variants : null;
    await this.withCatalogLocks([id], () => {
      const snapshot = this.cloneTables([
        "products",
        "product_variants",
        "order_items",
      ]);
      try {
        const product = (this.rows.products ?? []).find((row) => row.id === id);
        if (!product) throw dbError("Product not found");
        const failure = this.failWhen?.("products", "update", []);
        if (failure) throw failure;
        const keys = [
          "name",
          "slug",
          "description",
          "sku",
          "price",
          "category_id",
          "images",
          "tags",
          "low_stock_threshold",
        ] as const;
        for (const key of keys) {
          if (Object.prototype.hasOwnProperty.call(patch, key)) {
            product[key] = patch[key];
          }
        }
        if (Object.prototype.hasOwnProperty.call(patch, "legacy_in_stock")) {
          const tags = (Array.isArray(product.tags) ? product.tags : []).filter(
            (tag) => String(tag).trim().toLowerCase() !== "unavailable",
          );
          if (patch.legacy_in_stock === false) tags.push("unavailable");
          product.tags = tags;
        }
        if (typeof patch.catalog_status === "string") {
          const tags = (Array.isArray(product.tags) ? product.tags : []).filter(
            (tag) => {
              const normalized = String(tag).trim().toLowerCase();
              return normalized !== "draft" && normalized !== "unavailable";
            },
          );
          if (patch.catalog_status === "draft") tags.push("draft");
          if (patch.catalog_status === "out_of_stock") tags.push("unavailable");
          product.tags = tags;
        }
        if (variants) {
          const existing = (this.rows.product_variants ?? []).filter(
            (row) => row.product_id === id,
          );
          const kept = new Set(
            variants
              .map((entry) => (entry as Row).id)
              .filter(
                (variantId): variantId is string =>
                  typeof variantId === "string" &&
                  existing.some((row) => row.id === variantId),
              ),
          );
          for (const row of existing) {
            if (
              !kept.has(String(row.id)) &&
              this.variantIsHeld(String(row.id))
            ) {
              throw dbError(
                "A variant held by an open order cannot be removed.",
              );
            }
          }
          for (const row of existing) {
            if (kept.has(String(row.id))) row.sku = `tmp-${row.id}`;
          }
          const storedVariants = this.rows.product_variants ?? [];
          for (let index = storedVariants.length - 1; index >= 0; index -= 1) {
            const row = storedVariants[index];
            if (row.product_id === id && !kept.has(String(row.id))) {
              storedVariants.splice(index, 1);
            }
          }
          for (const entry of variants) {
            const variant = entry as Row;
            const variantId =
              typeof variant.id === "string" ? variant.id : undefined;
            if (variantId && kept.has(variantId)) {
              const row = storedVariants.find(
                (candidate) => candidate.id === variantId,
              );
              if (!row) continue;
              if (
                Object.prototype.hasOwnProperty.call(variant, "stock_count") &&
                Object.prototype.hasOwnProperty.call(
                  variant,
                  "expected_stock_count",
                ) &&
                Number(row.stock_count ?? 0) !==
                  Number(variant.expected_stock_count ?? 0)
              ) {
                throw dbError("Stock changed while this product was open.");
              }
              this.assertVariantSku(variant.sku, row);
              row.size = variant.size || null;
              row.material = variant.material || null;
              row.sku = variant.sku;
              if (
                Object.prototype.hasOwnProperty.call(variant, "stock_count")
              ) {
                row.stock_count = Math.max(0, Number(variant.stock_count || 0));
              }
            } else {
              const failure = this.failWhen?.("product_variants", "insert", []);
              if (failure) throw failure;
              this.assertVariantSku(variant.sku, null);
              storedVariants.push({
                id: crypto.randomUUID(),
                product_id: id,
                size: variant.size || null,
                material: variant.material || null,
                sku: variant.sku,
                stock_count: Math.max(0, Number(variant.stock_count || 0)),
              });
            }
          }
        }
        const remaining = (this.rows.product_variants ?? []).filter(
          (row) => row.product_id === id,
        );
        const variantTotal = remaining.reduce(
          (sum, row) => sum + Math.max(0, Number(row.stock_count || 0)),
          0,
        );
        const reconcile =
          patch.reconcile_variant_stock === true ||
          patch.reconcile_variant_stock === "true";
        const unavailable = this.quantityIsSellable(1, product.tags)
          ? false
          : Array.isArray(product.tags) &&
            product.tags.some(
              (tag) => String(tag).trim().toLowerCase() === "unavailable",
            );
        let nextStock = Number(product.stock_count ?? 0);
        let stockTouched = false;
        if (remaining.length > 0 && (variants || reconcile)) {
          nextStock = variantTotal;
          stockTouched = true;
        } else if (
          remaining.length === 0 &&
          Object.prototype.hasOwnProperty.call(patch, "stock_count")
        ) {
          if (
            Object.prototype.hasOwnProperty.call(
              patch,
              "expected_stock_count",
            ) &&
            Number(product.stock_count ?? 0) !==
              Number(patch.expected_stock_count ?? 0)
          ) {
            throw dbError("Stock changed while this product was open.");
          }
          nextStock = Math.max(0, Number(patch.stock_count ?? 0));
          stockTouched = true;
        }
        product.stock_count = nextStock;
        if (unavailable) {
          product.in_stock = false;
        } else if (
          Object.prototype.hasOwnProperty.call(patch, "legacy_in_stock")
        ) {
          product.in_stock = patch.legacy_in_stock !== false && nextStock > 0;
        } else if (Object.prototype.hasOwnProperty.call(patch, "in_stock")) {
          product.in_stock = patch.in_stock !== false && nextStock > 0;
        } else if (stockTouched) {
          product.in_stock = nextStock > 0;
        }
      } catch (error) {
        this.restoreTables(snapshot);
        throw error;
      }
    });
  }

  private async createCatalogProduct(args: Record<string, unknown>) {
    const product = (args.p_product ?? {}) as Row;
    const variants = Array.isArray(args.p_variants) ? args.p_variants : [];
    const snapshot = this.cloneTables(["products", "product_variants"]);
    try {
      const failure = this.failWhen?.("products", "insert", []);
      if (failure) throw failure;
      const id = crypto.randomUUID();
      const row: Row = {
        id,
        name: product.name,
        slug: product.slug,
        description: product.description ?? null,
        sku:
          typeof product.sku === "string" && product.sku.trim()
            ? product.sku.trim()
            : null,
        price: product.price,
        category_id: product.category_id ?? null,
        images: product.images ?? [],
        tags: product.tags ?? [],
        stock_count: Math.max(0, Number(product.stock_count || 0)),
        low_stock_threshold: Math.max(
          0,
          Number(product.low_stock_threshold ?? 5),
        ),
        in_stock: product.in_stock !== false,
      };
      this.assertKnownColumns("products", row);
      this.requireTable("products").push(row);
      for (const entry of variants) {
        const variant = entry as Row;
        const insertFailure = this.failWhen?.("product_variants", "insert", []);
        if (insertFailure) throw insertFailure;
        this.assertVariantSku(variant.sku, null);
        const variantRow: Row = {
          id: crypto.randomUUID(),
          product_id: id,
          size: variant.size || null,
          material: variant.material || null,
          sku: variant.sku,
          stock_count: Math.max(0, Number(variant.stock_count || 0)),
        };
        this.assertKnownColumns("product_variants", variantRow);
        this.requireTable("product_variants").push(variantRow);
      }
      const created = (this.rows.product_variants ?? []).filter(
        (variant) => variant.product_id === id,
      );
      if (created.length) {
        const total = created.reduce(
          (sum, variant) => sum + Number(variant.stock_count || 0),
          0,
        );
        row.stock_count = total;
        const unavailable =
          Array.isArray(row.tags) &&
          row.tags.some(
            (tag) => String(tag).trim().toLowerCase() === "unavailable",
          );
        row.in_stock = total > 0 && !unavailable;
      }
      return id;
    } catch (error) {
      this.restoreTables(snapshot);
      throw error;
    }
  }

  private async deleteCatalogProduct(args: Record<string, unknown>) {
    const id = String(args.p_product_id ?? "");
    await this.withCatalogLocks([id], () => {
      const products = this.rows.products ?? [];
      const product = products.find((row) => row.id === id);
      if (!product) throw dbError("Product not found");
      if (this.productIsHeld(id)) {
        throw dbError(
          "This product is held by an open order and cannot be deleted.",
        );
      }
      const variantIds = new Set(
        (this.rows.product_variants ?? [])
          .filter((variant) => variant.product_id === id)
          .map((variant) => variant.id),
      );
      for (let index = products.length - 1; index >= 0; index -= 1) {
        if (products[index].id === id) products.splice(index, 1);
      }
      const variants = this.rows.product_variants ?? [];
      for (let index = variants.length - 1; index >= 0; index -= 1) {
        if (variants[index].product_id === id) variants.splice(index, 1);
      }
      for (const line of this.rows.order_items ?? []) {
        if (line.product_id === id) line.product_id = null;
        if (variantIds.has(line.variant_id)) line.variant_id = null;
      }
    });
  }
}

interface StockItem {
  product_id: string;
  variant_id: string | null;
  quantity: number;
}

function asItems(value: unknown): StockItem[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => {
      const row = entry as Record<string, unknown>;
      return {
        product_id: String(row.product_id ?? ""),
        variant_id: row.variant_id ? String(row.variant_id) : null,
        quantity: Math.max(0, Math.floor(Number(row.quantity) || 0)),
      };
    })
    .filter((item) => item.quantity > 0 && item.product_id);
}

function reservationProductIds(args: Record<string, unknown>) {
  const ids = new Set<string>();
  for (const item of asItems(args.order_items)) ids.add(item.product_id);
  if (Array.isArray(args.p_lines)) {
    for (const entry of args.p_lines) {
      const productId = (entry as { product_id?: unknown }).product_id;
      if (typeof productId === "string" && productId) ids.add(productId);
    }
  }
  return [...ids];
}

interface SelectField {
  name: string;
  nested: string | null;
  inner: boolean;
}

class Query implements PromiseLike<QueryResult> {
  private operation: "select" | "insert" | "update" | "upsert" | "delete" =
    "select";
  private selectList = "*";
  private payload: Row | Row[] | null = null;
  private onConflict: string[] = [];
  private filters: QueryFilter[] = [];
  private foreignOrs: { table: string; filters: QueryFilter[] }[] = [];
  private limitN: number | null = null;
  private orderBy: {
    column: string;
    ascending: boolean;
    referencedTable?: string;
  } | null = null;
  private mode: "many" | "single" | "maybe" = "many";
  private head = false;
  private counted = false;

  constructor(
    private readonly db: MemoryDb,
    private readonly table: string,
  ) {}

  select(columns: string, options?: { count?: string; head?: boolean }) {
    this.selectList = columns;
    this.head = Boolean(options?.head);
    this.counted = options?.count === "exact";
    return this;
  }

  insert(payload: Row | Row[]) {
    this.operation = "insert";
    this.payload = payload;
    return this;
  }

  update(payload: Row) {
    this.operation = "update";
    this.payload = payload;
    return this;
  }

  upsert(payload: Row, options?: { onConflict?: string }) {
    this.operation = "upsert";
    this.payload = payload;
    this.onConflict = (options?.onConflict ?? "")
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
    return this;
  }

  delete() {
    this.operation = "delete";
    return this;
  }

  eq(column: string, value: unknown) {
    this.filters.push({ op: "eq", column, value });
    return this;
  }

  neq(column: string, value: unknown) {
    this.filters.push({ op: "neq", column, value });
    return this;
  }

  or(
    filters: string,
    options?: { referencedTable?: string; foreignTable?: string },
  ) {
    const referencedTable = options?.referencedTable ?? options?.foreignTable;
    const parsed = parseOrFilters(filters);
    if (referencedTable) {
      this.foreignOrs.push({ table: referencedTable, filters: parsed });
    } else {
      this.filters.push({ op: "or", column: "", value: parsed });
    }
    return this;
  }

  ilike(column: string, value: string) {
    this.filters.push({ op: "ilike", column, value });
    return this;
  }

  in(column: string, value: unknown[]) {
    this.filters.push({ op: "in", column, value });
    return this;
  }

  lt(column: string, value: unknown) {
    this.filters.push({ op: "lt", column, value });
    return this;
  }

  is(column: string, value: unknown) {
    this.filters.push({ op: "is", column, value });
    return this;
  }

  limit(count: number) {
    this.limitN = count;
    this.db.limits.push({ table: this.table, count });
    return this;
  }

  order(
    column: string,
    options?: {
      ascending?: boolean;
      referencedTable?: string;
      foreignTable?: string;
    },
  ) {
    const referencedTable = options?.referencedTable ?? options?.foreignTable;
    this.orderBy = {
      column,
      ascending: options?.ascending !== false,
      referencedTable,
    };
    this.db.orders.push(
      referencedTable
        ? { table: this.table, column, referencedTable }
        : { table: this.table, column },
    );
    return this;
  }

  single() {
    this.mode = "single";
    return this;
  }

  maybeSingle() {
    this.mode = "maybe";
    return this;
  }

  then<TResult1 = QueryResult, TResult2 = never>(
    onfulfilled?:
      ((value: QueryResult) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ) {
    return this.execute().then(onfulfilled, onrejected);
  }

  private async execute(): Promise<QueryResult> {
    try {
      const injected = this.db.failWhen?.(
        this.table,
        this.operation,
        this.filters,
      );
      if (injected) return { data: null, error: injected, count: null };
      if (this.operation === "select") return this.runSelect();
      if (this.operation === "insert") return this.runInsert();
      if (this.operation === "update") return this.runUpdate();
      if (this.operation === "upsert") return this.runUpsert();
      return this.runDelete();
    } catch (error) {
      return {
        data: null,
        error: asDbError(error),
        count: null,
      };
    }
  }

  private runSelect(): QueryResult {
    const fields = parseSelect(this.selectList);
    this.assertFields(fields);
    let rows = this.db
      .requireTable(this.table)
      .filter((row) => matches(row, this.filters));
    const innerFields = fields.filter((field) => field.inner);
    if (innerFields.length > 0) {
      rows = rows.filter((row) =>
        innerFields.every((field) => this.innerMatch(row, field)),
      );
    }
    if (this.orderBy?.referencedTable) {
      const { column, ascending, referencedTable } = this.orderBy;
      rows = [...rows].sort((left, right) => {
        const compared = String(
          this.referencedValue(left, referencedTable, column) ?? "",
        ).localeCompare(
          String(this.referencedValue(right, referencedTable, column) ?? ""),
        );
        return ascending ? compared : -compared;
      });
    } else if (this.orderBy) {
      const { column, ascending } = this.orderBy;
      rows = [...rows].sort((left, right) => {
        const compared = String(left[column] ?? "").localeCompare(
          String(right[column] ?? ""),
        );
        return ascending ? compared : -compared;
      });
    }
    if (this.limitN != null) rows = rows.slice(0, this.limitN);
    const count = this.counted ? rows.length : null;
    if (this.head) return { data: null, error: null, count };
    return this.finish(
      rows.map((row) => this.project(row, fields)),
      count,
    );
  }

  private runInsert(): QueryResult {
    const incoming = Array.isArray(this.payload)
      ? this.payload
      : [this.payload ?? {}];
    const stored = this.db.requireTable(this.table);
    const inserted: Row[] = [];
    for (const row of incoming) {
      this.db.assertKnownColumns(this.table, row);
      this.assertStatus(row.status);
      this.assertUnique(row, null);
      const next = this.withDefaults(row);
      stored.push(next);
      inserted.push(next);
    }
    this.record("insert", this.payload, inserted.length);
    if (
      this.selectList === "*" &&
      this.operation === "insert" &&
      this.mode === "many" &&
      !this.counted
    ) {
      // Insert without a following select still records rows. Callers only read `error`.
    }
    if (!this.selected()) return { data: null, error: null, count: null };
    const fields = parseSelect(this.selectList);
    this.assertFields(fields);
    return this.finish(
      inserted.map((row) => this.project(row, fields)),
      inserted.length,
    );
  }

  private runUpdate(): QueryResult {
    const patch = (this.payload ?? {}) as Row;
    this.db.assertKnownColumns(this.table, patch);
    const rows = this.db
      .requireTable(this.table)
      .filter((row) => matches(row, this.filters));
    this.record("update", patch, rows.length);
    for (const row of rows) {
      const nextStatus = Object.prototype.hasOwnProperty.call(patch, "status")
        ? patch.status
        : row.status;
      this.assertStatus(nextStatus);
      Object.assign(row, patch);
    }
    if (!this.selected())
      return { data: null, error: null, count: rows.length };
    const fields = parseSelect(this.selectList);
    this.assertFields(fields);
    return this.finish(
      rows.map((row) => this.project(row, fields)),
      rows.length,
    );
  }

  private runUpsert(): QueryResult {
    const patch = { ...((this.payload ?? {}) as Row) };
    this.db.assertKnownColumns(this.table, patch);
    this.assertStatus(patch.status);
    const stored = this.db.requireTable(this.table);
    const existing = stored.find((row) =>
      this.onConflict.every((column) => row[column] === patch[column]),
    );
    let saved: Row;
    if (existing) {
      Object.assign(existing, patch);
      saved = existing;
    } else {
      this.assertUnique(patch, null);
      saved = this.withDefaults(patch);
      stored.push(saved);
    }
    this.record("upsert", patch, 1);
    if (!this.selected()) return { data: saved, error: null, count: 1 };
    const fields = parseSelect(this.selectList);
    this.assertFields(fields);
    return this.finish([this.project(saved, fields)], 1);
  }

  private runDelete(): QueryResult {
    const stored = this.db.requireTable(this.table);
    const kept = stored.filter((row) => !matches(row, this.filters));
    const removed = stored.length - kept.length;
    stored.splice(0, stored.length, ...kept);
    this.record("delete", null, removed);
    return { data: null, error: null, count: removed };
  }

  private record(
    op: DbWrite["op"],
    payload: Row | Row[] | null,
    matched: number,
  ) {
    this.db.writes.push({
      table: this.table,
      op,
      payload,
      filters: this.filters.map((filter) => ({ ...filter })),
      matched,
    });
  }

  private selected() {
    return this.selectList !== "*" || this.mode !== "many";
  }

  private finish(rows: Row[], count: number | null): QueryResult {
    if (this.mode === "many") return { data: rows, error: null, count };
    if (rows.length !== 1) {
      if (this.mode === "maybe") return { data: null, error: null, count };
      return {
        data: null,
        error: dbError(
          "JSON object requested, multiple (or no) rows returned",
          "PGRST116",
        ),
        count,
      };
    }
    return { data: rows[0], error: null, count };
  }

  private assertFields(fields: SelectField[]) {
    const columns = this.db.schema.tables[this.table];
    if (!columns)
      throw dbError(`relation "${this.table}" does not exist`, "42P01");
    for (const field of fields) {
      if (field.nested) {
        const childColumns = this.db.schema.tables[field.name];
        if (!childColumns) {
          throw dbError(`relation "${field.name}" does not exist`, "42P01");
        }
        for (const child of parseSelect(field.nested)) {
          if (child.nested || child.name === "*") continue;
          if (!childColumns.includes(child.name)) {
            throw dbError(
              `column ${field.name}.${child.name} does not exist`,
              "42703",
            );
          }
        }
        continue;
      }
      if (field.name !== "*" && !columns.includes(field.name)) {
        throw dbError(
          `column ${this.table}.${field.name} does not exist`,
          "42703",
        );
      }
    }
  }

  private project(row: Row, fields: SelectField[]) {
    if (fields.length === 1 && fields[0].name === "*" && !fields[0].nested)
      return { ...row };
    const projected: Row = {};
    for (const field of fields) {
      if (field.nested) {
        projected[field.name] = this.embed(row, field);
        continue;
      }
      projected[field.name] = row[field.name];
    }
    return projected;
  }

  private innerMatch(row: Row, field: SelectField) {
    if (this.table === "payments" && field.name === "orders") {
      const parent = this.db
        .rowsOf("orders")
        .find((order) => order.id === row.order_id);
      if (!parent) return false;
      return this.foreignOrs
        .filter((group) => group.table === "orders")
        .every((group) =>
          matches(parent, [{ op: "or", column: "", value: group.filters }]),
        );
    }
    const embedded = this.embed(row, field);
    return Array.isArray(embedded) ? embedded.length > 0 : embedded != null;
  }

  private referencedValue(row: Row, table: string | undefined, column: string) {
    if (this.table === "payments" && table === "orders") {
      const parent = this.db
        .rowsOf("orders")
        .find((order) => order.id === row.order_id);
      return parent?.[column];
    }
    return row[column];
  }

  private embed(row: Row, field: SelectField): Row | Row[] | null {
    if (this.table === "payments" && field.name === "orders") {
      const parent = this.db
        .rowsOf("orders")
        .find((order) => order.id === row.order_id);
      if (!parent) return null;
      return this.projectColumns(parent, field.nested ?? "*");
    }
    const fk =
      this.table === "products" && field.name === "product_variants"
        ? "product_id"
        : ORDER_FK[field.name];
    const children = (this.db.rowsOf(field.name) ?? []).filter(
      (child) => child[fk] === row.id,
    );
    return children.map((child) =>
      this.projectColumns(child, field.nested ?? "*"),
    );
  }

  private projectColumns(row: Row, nested: string) {
    const nestedFields = parseSelect(nested);
    if (
      nestedFields.length === 1 &&
      nestedFields[0].name === "*" &&
      !nestedFields[0].nested
    ) {
      return { ...row };
    }
    const projected: Row = {};
    for (const nestedField of nestedFields)
      projected[nestedField.name] = row[nestedField.name];
    return projected;
  }

  private assertStatus(status: unknown) {
    if (this.table !== "orders" || status == null) return;
    if (!this.db.schema.orderStatuses.includes(String(status))) {
      throw dbError(
        `new row for relation "orders" violates check constraint "orders_status_check"`,
        "23514",
      );
    }
  }

  private assertUnique(row: Row, ignore: Row | null) {
    const stored = this.db
      .requireTable(this.table)
      .filter((candidate) => candidate !== ignore);
    if (this.table === "orders" && row.stripe_session_id) {
      if (
        stored.some(
          (candidate) => candidate.stripe_session_id === row.stripe_session_id,
        )
      ) {
        throw dbError(
          "duplicate key value violates unique constraint",
          "23505",
        );
      }
    }
    if (this.table === "payments") {
      if (
        stored.some(
          (candidate) =>
            candidate.provider === row.provider &&
            candidate.provider_payment_intent_id ===
              row.provider_payment_intent_id,
        )
      ) {
        throw dbError(
          "duplicate key value violates unique constraint",
          "23505",
        );
      }
    }
    if (this.table === "payment_webhook_events") {
      if (
        stored.some(
          (candidate) =>
            candidate.provider === row.provider &&
            candidate.provider_event_id === row.provider_event_id,
        )
      ) {
        throw dbError(
          "duplicate key value violates unique constraint",
          "23505",
        );
      }
    }
  }

  private withDefaults(row: Row) {
    const next: Row = { ...row };
    if (next.id == null) next.id = crypto.randomUUID();
    const columns = this.db.schema.tables[this.table] ?? [];
    const now = new Date().toISOString();
    if (columns.includes("created_at") && next.created_at == null)
      next.created_at = now;
    if (columns.includes("updated_at") && next.updated_at == null)
      next.updated_at = now;
    if (this.table === "orders") {
      if (next.inventory_reserved == null) next.inventory_reserved = false;
      if (next.verification_completed == null)
        next.verification_completed = false;
      if (next.status == null) next.status = "pending";
    }
    return next;
  }
}

function parseSelect(input: string): SelectField[] {
  if (!input || input.trim() === "*")
    return [{ name: "*", nested: null, inner: false }];
  const parts: string[] = [];
  let current = "";
  let depth = 0;
  for (const ch of input) {
    if (ch === "(") depth += 1;
    if (ch === ")" && depth > 0) depth -= 1;
    if (ch === "," && depth === 0) {
      parts.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  if (current.trim()) parts.push(current.trim());
  return parts.map((part) => {
    const nested = part.match(
      /^([a-z_][a-z0-9_]*)(?:!(inner|left))?\((.*)\)$/i,
    );
    if (nested) {
      return {
        name: nested[1],
        nested: nested[3],
        inner: nested[2]?.toLowerCase() === "inner",
      };
    }
    return { name: part, nested: null, inner: false };
  });
}

function parseOrFilters(filters: string): QueryFilter[] {
  return filters
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const match = part.match(
        /^([a-z_][a-z0-9_]*)\.(eq|neq|is|lt|ilike)\.(.*)$/i,
      );
      if (!match) {
        throw dbError(`unsupported or filter "${part}"`);
      }
      const op = match[2].toLowerCase() as QueryFilter["op"];
      const raw = match[3];
      let value: unknown = raw;
      if (op === "is" && raw === "null") value = null;
      if (op === "is" && raw === "true") value = true;
      if (op === "is" && raw === "false") value = false;
      return { op, column: match[1], value };
    });
}

function ilikeMatch(value: unknown, pattern: unknown) {
  const source = String(value ?? "");
  const raw = String(pattern ?? "");
  const escaped = raw
    .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, ".*")
    .replace(/%/g, ".*");
  return new RegExp(`^${escaped}$`, "i").test(source);
}

function matches(row: Row, filters: QueryFilter[]): boolean {
  return filters.every((filter) => {
    if (filter.op === "or") {
      const group = Array.isArray(filter.value)
        ? (filter.value as QueryFilter[])
        : [];
      return group.some((inner) => matches(row, [inner]));
    }
    const value = row[filter.column];
    if (filter.op === "eq") return value === filter.value;
    if (filter.op === "neq") return value != null && value !== filter.value;
    if (filter.op === "in")
      return Array.isArray(filter.value) && filter.value.includes(value);
    if (filter.op === "is")
      return value === filter.value || (filter.value === null && value == null);
    if (filter.op === "lt")
      return String(value ?? "") < String(filter.value ?? "");
    if (filter.op === "ilike") return ilikeMatch(value, filter.value);
    return false;
  });
}

export function createCheckoutDb() {
  const db = new MemoryDb();
  db.seed("products", [
    {
      id: "prod-amethyst",
      slug: "amethyst-bracelet-xv",
      name: "Amethyst Bracelet XV (5mm)",
      price: 100,
      stock_count: 5,
      in_stock: true,
      low_stock_threshold: 5,
      sku: "JQJ-AMETH-XV",
    },
  ]);
  return db;
}

export const checkoutCustomer = {
  email: "buyer@example.com",
  firstName: "Ada",
  lastName: "Lovelace",
  address: "1 Atelier Lane",
  apartment: "",
  city: "Austin",
  region: "TX",
  country: "United States",
  phone: "555-0100",
};

export function checkoutItem(overrides: Record<string, unknown> = {}) {
  return {
    id: "prod-amethyst",
    slug: "amethyst-bracelet-xv",
    name: "Amethyst Bracelet XV (5mm)",
    price: 1,
    quantity: 1,
    ...overrides,
  };
}
