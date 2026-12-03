import {
  isHiddenPaymentTestListing,
  MANUAL_UNAVAILABLE_TAG,
} from "@/lib/inventory";

/** Low-stock alerts count items with fewer than this many units. */
export const LOW_STOCK_BELOW = 5;

export const DRAFT_TAG = "draft";

export type CatalogStatus = "active" | "draft" | "out_of_stock";

export type CatalogVariant = {
  id: string;
  size: string | null;
  material: string | null;
  sku: string;
  stock_count: number;
};

export type AdminCatalogProduct = {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  price: number;
  sku: string | null;
  category_id?: string | null;
  images?: string[] | null;
  tags?: string[] | null;
  low_stock_threshold: number;
  stock_count: number;
  in_stock: boolean;
  product_variants?: CatalogVariant[] | null;
  categories?: { name?: string | null; slug?: string | null } | null;
};

export type AdminCategory = {
  id: string;
  name: string;
  slug: string;
};

type CatalogLike = {
  slug?: string | null;
  name?: string | null;
  stock_count?: number | string | null;
  in_stock?: boolean | null;
  tags?: string[] | null;
  category_id?: string | null;
  categories?: { name?: string | null; slug?: string | null } | null;
};

export function isListedAdminProduct(product: { slug?: string | null }) {
  return !isHiddenPaymentTestListing(product.slug);
}

export function visibleAdminProducts<T extends { slug?: string | null }>(
  products: readonly T[],
): T[] {
  return products.filter((product) => isListedAdminProduct(product));
}

export function catalogStatus(product: CatalogLike): CatalogStatus {
  const tags = product.tags ?? [];
  if (tags.some((tag) => tag.trim().toLowerCase() === DRAFT_TAG)) {
    return "draft";
  }
  if (tags.some((tag) => tag.trim().toLowerCase() === MANUAL_UNAVAILABLE_TAG)) {
    return "out_of_stock";
  }
  const stock = Number(product.stock_count ?? 0);
  if (product.in_stock === false || !Number.isFinite(stock) || stock <= 0) {
    return "out_of_stock";
  }
  return "active";
}

export function catalogStatusLabel(status: CatalogStatus): string {
  if (status === "draft") return "Draft";
  if (status === "out_of_stock") return "Out of Stock";
  return "Active";
}

/** Keep draft and other tags while the legacy in_stock flag is changed. */
export function tagsForLegacyInStock(
  current: readonly string[] | null | undefined,
  inStock: boolean,
): string[] {
  const tags = (current ?? []).filter(
    (tag) => tag.trim().toLowerCase() !== MANUAL_UNAVAILABLE_TAG,
  );
  if (!inStock) tags.push(MANUAL_UNAVAILABLE_TAG);
  return tags;
}

export function tagsForStatus(
  current: readonly string[] | null | undefined,
  status: CatalogStatus,
): string[] {
  const tags = (current ?? []).filter((tag) => {
    const normalized = tag.trim().toLowerCase();
    return normalized !== DRAFT_TAG && normalized !== MANUAL_UNAVAILABLE_TAG;
  });
  if (status === "draft") tags.push(DRAFT_TAG);
  if (status === "out_of_stock") tags.push(MANUAL_UNAVAILABLE_TAG);
  return tags;
}

export function inStockForStatus(
  status: CatalogStatus,
  stockCount: number,
): boolean {
  if (status === "out_of_stock") return false;
  if (status === "active") return stockCount > 0;
  return stockCount > 0;
}

export function isLowStockAlert(product: CatalogLike): boolean {
  if (!isListedAdminProduct(product)) return false;
  const stock = Number(product.stock_count ?? 0);
  return Number.isFinite(stock) && stock < LOW_STOCK_BELOW;
}

export function countLowStockAlerts(products: readonly CatalogLike[]): number {
  return visibleAdminProducts(products).filter((product) =>
    isLowStockAlert(product),
  ).length;
}

export function countPendingOrders(
  orders: readonly { status?: string | null }[],
): number {
  return orders.filter(
    (order) => (order.status ?? "").trim().toLowerCase() === "pending",
  ).length;
}

export function filterCatalogProducts<T extends CatalogLike>(
  products: readonly T[],
  query: {
    search?: string;
    category?: string;
    status?: CatalogStatus | "all";
  },
): T[] {
  const search = (query.search ?? "").trim().toLowerCase();
  const category = (query.category ?? "").trim().toLowerCase();
  const status = query.status ?? "all";

  return visibleAdminProducts(products).filter((product) => {
    if (status !== "all" && catalogStatus(product) !== status) return false;
    if (category && category !== "all") {
      const name = product.categories?.name?.trim().toLowerCase() ?? "";
      const slug = product.categories?.slug?.trim().toLowerCase() ?? "";
      const id = (product.category_id ?? "").trim().toLowerCase();
      if (name !== category && slug !== category && id !== category) {
        return false;
      }
    }
    if (!search) return true;
    return (product.name ?? "").toLowerCase().includes(search);
  });
}

export function slugifyProductTitle(title: string): string {
  const slug = title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return slug || "product";
}

export function isSafeCatalogImagePath(value: string): boolean {
  if (!value.startsWith("/products/") && !value.startsWith("/uploads/")) {
    return false;
  }
  if (value.startsWith("//")) return false;
  if (value.includes("..") || value.includes("\\") || value.includes("?")) {
    return false;
  }
  return true;
}

export type CatalogWrite = {
  name?: string;
  description?: string | null;
  price?: number;
  category_id?: string | null;
  images?: string[];
  tags?: string[];
  slug?: string;
};

export function readCatalogWrite(
  input: Record<string, unknown>,
): { ok: true; value: CatalogWrite } | { ok: false; error: string } {
  const value: CatalogWrite = {};

  if (typeof input.name === "string") {
    const name = input.name.trim();
    if (!name) return { ok: false, error: "Enter a product title." };
    value.name = name;
  }

  if (typeof input.description === "string") {
    value.description = input.description.trim();
  }

  if (input.price !== undefined && input.price !== null && input.price !== "") {
    const price = Number(input.price);
    if (!Number.isFinite(price) || price < 0) {
      return { ok: false, error: "Enter a valid price." };
    }
    value.price = Math.round(price * 100) / 100;
  }

  if ("category_id" in input) {
    const category =
      typeof input.category_id === "string" ? input.category_id.trim() : "";
    value.category_id = category || null;
  }

  if (Array.isArray(input.images)) {
    const images = input.images.filter(
      (item): item is string =>
        typeof item === "string" && isSafeCatalogImagePath(item.trim()),
    );
    const rejected = input.images.some(
      (item) =>
        typeof item === "string" &&
        item.trim().length > 0 &&
        !isSafeCatalogImagePath(item.trim()),
    );
    if (rejected && images.length === 0) {
      return { ok: false, error: "Use images uploaded to this store." };
    }
    value.images = images.map((item) => item.trim());
  }

  if (Array.isArray(input.tags)) {
    value.tags = input.tags.filter(
      (item): item is string =>
        typeof item === "string" && item.trim().length > 0,
    );
  }

  if (typeof input.slug === "string" && input.slug.trim()) {
    value.slug = slugifyProductTitle(input.slug);
  }

  return { ok: true, value };
}
