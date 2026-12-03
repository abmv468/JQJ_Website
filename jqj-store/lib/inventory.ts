import type { SupabaseClient } from "@supabase/supabase-js";
import { PAYMENT_TEST_SLUG, paymentTestListingHidden } from "@/data/products";

type Json = string | number | boolean | null | { [key: string]: Json } | Json[];

// Same slug the PDP hide keeps out of getProductBySlug. A live products row
// does not make it sellable while that hide stays on.
export function isHiddenPaymentTestListing(slug?: string | null) {
  return paymentTestListingHidden && (slug ?? "").trim() === PAYMENT_TEST_SLUG;
}

export interface CheckoutItemInput {
  id?: string;
  slug?: string;
  name: string;
  price: number;
  quantity: number;
  size?: string;
  material?: string;
  sku?: string;
}

export interface InventoryVariant {
  id: string;
  product_id: string;
  size: string | null;
  material: string | null;
  sku: string;
  stock_count: number;
}

export interface InventoryProduct {
  id: string;
  slug: string;
  name: string;
  price: number;
  stock_count: number;
  in_stock: boolean;
  low_stock_threshold: number | null;
  sku: string | null;
  tags?: string[] | null;
  product_variants: InventoryVariant[] | null;
}

/** Survives inventory reserve/restore, which rewrite `in_stock` from quantity. */
export const MANUAL_UNAVAILABLE_TAG = "unavailable";

/** Draft rows, and rows marked out of stock while units remain, cannot be sold. */
export function isDraftCatalogProduct(product: { tags?: string[] | null }) {
  return (product.tags ?? []).some(
    (tag) => tag.trim().toLowerCase() === "draft",
  );
}

export function isManuallyUnavailable(product: { tags?: string[] | null }) {
  return (product.tags ?? []).some(
    (tag) => tag.trim().toLowerCase() === MANUAL_UNAVAILABLE_TAG,
  );
}

export function isUnsellableCatalogProduct(product: {
  in_stock?: boolean | null;
  tags?: string[] | null;
}) {
  return (
    product.in_stock === false ||
    isDraftCatalogProduct(product) ||
    isManuallyUnavailable(product)
  );
}

export interface ResolvedCheckoutItem {
  item: CheckoutItemInput;
  product: InventoryProduct;
  variant: InventoryVariant | null;
  requestedQuantity: number;
  availableQuantity: number;
}

export interface StockValidationResult {
  ok: boolean;
  resolved: ResolvedCheckoutItem[];
  errors: string[];
}

function normalize(value?: string | null) {
  return (value ?? "").trim().toLowerCase();
}

function toPositiveInt(value: number) {
  return Math.max(0, Math.floor(Number(value) || 0));
}

function hasVariants(product: InventoryProduct) {
  return Boolean(product.product_variants?.length);
}

function findVariant(product: InventoryProduct, item: CheckoutItemInput) {
  const variants = product.product_variants ?? [];
  if (!variants.length) return null;

  if (item.sku) {
    const bySku = variants.find((variant) => variant.sku === item.sku);
    if (bySku) return bySku;
  }

  const targetSize = normalize(item.size);
  const targetMaterial = normalize(item.material);
  if (targetSize || targetMaterial) {
    const byAttributes = variants.find((variant) => {
      const sizeMatch = targetSize
        ? normalize(variant.size) === targetSize
        : true;
      const materialMatch = targetMaterial
        ? normalize(variant.material) === targetMaterial
        : true;
      return sizeMatch && materialMatch;
    });
    if (byAttributes) return byAttributes;
  }

  return variants.length === 1 ? variants[0] : null;
}

export async function fetchInventoryBySlugs(
  supabase: SupabaseClient,
  slugs: string[],
): Promise<Map<string, InventoryProduct>> {
  if (!slugs.length) return new Map();

  const { data, error } = await supabase
    .from("products")
    .select(
      "id, slug, name, price, stock_count, in_stock, low_stock_threshold, sku, tags, product_variants(id, product_id, size, material, sku, stock_count)",
    )
    .in("slug", slugs);

  if (error) throw error;

  return new Map(
    (data ?? []).map((product) => [product.slug, product as InventoryProduct]),
  );
}

export function validateCheckoutItems(
  items: CheckoutItemInput[],
  inventoryBySlug: Map<string, InventoryProduct>,
): StockValidationResult {
  const errors: string[] = [];
  const resolved: ResolvedCheckoutItem[] = [];

  for (const item of items) {
    const quantity = toPositiveInt(item.quantity);
    const slug = item.slug?.trim();
    const product = slug ? inventoryBySlug.get(slug) : undefined;

    // fetchInventoryBySlugs returns whatever products row matches the slug.
    // Refuse the hidden payment-test listing before stock or variant checks,
    // even when that row is in stock and looks sellable.
    if (
      !product ||
      isHiddenPaymentTestListing(slug) ||
      isHiddenPaymentTestListing(product.slug) ||
      isDraftCatalogProduct(product) ||
      isManuallyUnavailable(product)
    ) {
      errors.push(`Product "${item.name}" is unavailable.`);
      continue;
    }

    const variant = findVariant(product, item);

    if (hasVariants(product) && !variant) {
      errors.push(`Select a valid size/material option for "${product.name}".`);
      continue;
    }

    const availableQuantity = variant
      ? toPositiveInt(variant.stock_count)
      : toPositiveInt(product.stock_count);

    if (quantity < 1) {
      errors.push(`Quantity for "${product.name}" must be at least 1.`);
      continue;
    }

    if (product.in_stock === false && availableQuantity > 0) {
      errors.push(`Product "${item.name}" is unavailable.`);
      continue;
    }

    if (availableQuantity < quantity) {
      errors.push(
        availableQuantity > 0
          ? `"${product.name}" only has ${availableQuantity} item(s) left.`
          : `"${product.name}" is out of stock.`,
      );
      continue;
    }

    resolved.push({
      item,
      product,
      variant,
      requestedQuantity: quantity,
      availableQuantity,
    });
  }

  return {
    ok: errors.length === 0,
    resolved,
    errors,
  };
}

export async function reserveStock(
  supabase: SupabaseClient,
  resolvedItems: ResolvedCheckoutItem[],
) {
  const reservations = buildReservations(resolvedItems);

  try {
    const { data, error } = await supabase.rpc("reserve_inventory", {
      order_items: reservations as unknown as Json,
    });

    if (error) throw error;

    const result = (data ?? []) as { success: boolean; message: string }[];
    const failed = result.find((row) => !row.success);
    if (failed) {
      throw new Error(failed.message || "Insufficient stock");
    }
    return;
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes("stock") || err.message.includes("Stock"))
    ) {
      throw err;
    }
    throw new Error("Inventory reservation failed. Please retry checkout.");
  }
}

export async function restoreStock(
  supabase: SupabaseClient,
  resolvedItems: ResolvedCheckoutItem[],
) {
  const reservations = buildReservations(resolvedItems);
  const { data, error } = await supabase.rpc("restore_inventory", {
    order_items: reservations as unknown as Json,
  });
  if (error) throw error;

  const result = (data ?? []) as { success: boolean; message: string }[];
  const failed = result.find((row) => !row.success);
  if (failed) {
    throw new Error(failed.message || "Stock restore failed");
  }
}

function buildReservations(resolvedItems: ResolvedCheckoutItem[]) {
  const aggregate = new Map<
    string,
    { product_id: string; variant_id: string | null; quantity: number }
  >();

  for (const line of resolvedItems) {
    const key = line.variant ? `v:${line.variant.id}` : `p:${line.product.id}`;
    const existing = aggregate.get(key);
    if (existing) {
      existing.quantity += line.requestedQuantity;
      continue;
    }
    aggregate.set(key, {
      product_id: line.product.id,
      variant_id: line.variant?.id ?? null,
      quantity: line.requestedQuantity,
    });
  }

  return Array.from(aggregate.values());
}

export interface ReservedOrderLine {
  product_id: string;
  variant_id: string | null;
  product_name: string;
  sku: string | null;
  variant_size: string | null;
  variant_material: string | null;
  quantity: number;
  price_at_purchase: number;
  line_item_meta?: Record<string, Json> | null;
}

export function reservedOrderLines(
  resolvedItems: ResolvedCheckoutItem[],
  priceFor: (line: ResolvedCheckoutItem) => number,
  metaFor?: (line: ResolvedCheckoutItem) => Record<string, Json> | null,
): ReservedOrderLine[] {
  return resolvedItems.map((line) => ({
    product_id: line.product.id,
    variant_id: line.variant?.id ?? null,
    product_name: line.product.name,
    sku: line.variant?.sku ?? line.product.sku,
    variant_size: line.variant?.size ?? line.item.size ?? null,
    variant_material: line.variant?.material ?? line.item.material ?? null,
    quantity: line.requestedQuantity,
    price_at_purchase: priceFor(line),
    ...(metaFor ? { line_item_meta: metaFor(line) } : {}),
  }));
}

export async function reserveOrderInventory(
  supabase: SupabaseClient,
  orderId: string,
  reservations: ReadonlyArray<{
    product_id: string;
    variant_id: string | null;
    quantity: number;
  }>,
  lines?: readonly ReservedOrderLine[] | null,
) {
  const args: {
    p_order_id: string;
    order_items: Json;
    p_lines?: Json;
  } = {
    p_order_id: orderId,
    order_items: reservations as unknown as Json,
  };
  if (lines) args.p_lines = lines as unknown as Json;

  const { data, error } = await supabase.rpc("reserve_order_inventory", args);
  if (error) throw error;

  const result = (data ?? []) as {
    success: boolean;
    already_reserved: boolean;
    message: string;
  }[];
  const failed = result.find((row) => !row.success);
  if (failed) {
    throw new Error(failed.message || "Inventory reservation failed");
  }
  return { alreadyReserved: Boolean(result[0]?.already_reserved) };
}

export async function reserveStockForOrder(
  supabase: SupabaseClient,
  orderId: string,
  resolvedItems: ResolvedCheckoutItem[],
  lines?: readonly ReservedOrderLine[] | null,
) {
  return reserveOrderInventory(
    supabase,
    orderId,
    buildReservations(resolvedItems),
    lines,
  );
}

export async function restoreStockForOrder(
  supabase: SupabaseClient,
  orderId: string,
  resolvedItems: ResolvedCheckoutItem[],
) {
  const reservations = buildReservations(resolvedItems);
  const { data, error } = await supabase.rpc("restore_order_inventory", {
    p_order_id: orderId,
    order_items: reservations as unknown as Json,
  });
  if (error) throw error;

  const result = (data ?? []) as {
    success: boolean;
    was_reserved: boolean;
    message: string;
  }[];
  const failed = result.find((row) => !row.success);
  if (failed) {
    throw new Error(failed.message || "Inventory restore failed");
  }
}
