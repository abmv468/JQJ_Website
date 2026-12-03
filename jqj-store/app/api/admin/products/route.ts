import { NextResponse } from "next/server";
import {
  readCatalogWrite,
  slugifyProductTitle,
  tagsForLegacyInStock,
  tagsForStatus,
  type CatalogStatus,
} from "@/lib/admin/catalog";
import { requireAdmin } from "@/lib/auth/require-admin";
import { isHiddenPaymentTestListing } from "@/lib/inventory";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

const productSelect =
  "id, name, slug, description, sku, price, category_id, images, tags, in_stock, stock_count, low_stock_threshold, created_at, categories(name, slug), product_variants(id, size, material, sku, stock_count)";

interface VariantPayload {
  id?: string;
  size?: string | null;
  material?: string | null;
  sku: string;
  stock_count?: number;
  expected_stock_count?: number;
}

function hiddenProductResponse() {
  return NextResponse.json(
    { error: "Product not found" },
    { status: 404, headers: noStore },
  );
}

async function uniqueSlug(
  supabase: ReturnType<typeof createAdminClient>,
  base: string,
) {
  const baseSlug = base || "product";
  for (let attempt = 1; attempt < 50; attempt += 1) {
    const candidate = attempt === 1 ? baseSlug : `${baseSlug}-${attempt}`;
    if (isHiddenPaymentTestListing(candidate)) continue;
    const { data, error } = await supabase
      .from("products")
      .select("id")
      .eq("slug", candidate)
      .maybeSingle();
    if (error) throw error;
    if (!data) return candidate;
  }
  throw new Error("Could not choose a unique product slug");
}

class CatalogConflict extends Error {}

function isCatalogConflict(message: string) {
  return (
    message.includes("cannot be removed") ||
    message.includes("cannot be deleted") ||
    message.includes("being reserved by checkout") ||
    message.includes("Stock changed while this product was open")
  );
}

function hasOwn(value: object, key: string) {
  return Object.prototype.hasOwnProperty.call(value, key);
}

function isCatalogStatus(value: string): value is CatalogStatus {
  return value === "active" || value === "draft" || value === "out_of_stock";
}

function deriveStockFromVariants(variants?: VariantPayload[]) {
  if (!variants?.length) return null;
  const stock_count = variants.reduce(
    (sum, variant) => sum + Math.max(0, Number(variant.stock_count || 0)),
    0,
  );
  return {
    stock_count,
    in_stock: stock_count > 0,
  };
}

export async function GET(req: Request) {
  try {
    const authError = await requireAdmin(req);
    if (authError) return authError;

    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from("products")
      .select(productSelect)
      .order("created_at", { ascending: false });
    if (error) throw error;
    const products = (data ?? []).filter(
      (product) => !isHiddenPaymentTestListing(product.slug),
    );
    return NextResponse.json({ products }, { headers: noStore });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load products" },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  try {
    const authError = await requireAdmin(req);
    if (authError) return authError;

    const body = (await req.json()) as Record<string, unknown>;
    const variants = Array.isArray(body.variants)
      ? (body.variants as VariantPayload[])
      : [];
    const catalog = readCatalogWrite(body);
    if (!catalog.ok) {
      return NextResponse.json(
        { error: catalog.error },
        { status: 400, headers: noStore },
      );
    }
    if (!catalog.value.name) {
      return NextResponse.json(
        { error: "Enter a product title." },
        { status: 400, headers: noStore },
      );
    }
    if (catalog.value.price === undefined) {
      return NextResponse.json(
        { error: "Enter a valid price." },
        { status: 400, headers: noStore },
      );
    }
    const requestedSlug = slugifyProductTitle(
      catalog.value.slug || catalog.value.name,
    );
    if (isHiddenPaymentTestListing(requestedSlug)) {
      return hiddenProductResponse();
    }

    const supabase = createAdminClient();
    const slug = await uniqueSlug(supabase, requestedSlug);
    const stockFromVariants = deriveStockFromVariants(variants);
    const stockCount = Math.max(0, Number(body.stock_count ?? 0));
    const requestedStatus =
      typeof body.status === "string" && isCatalogStatus(body.status)
        ? body.status
        : "active";
    const total = stockFromVariants?.stock_count ?? stockCount;
    const payload = {
      name: catalog.value.name,
      slug,
      description: catalog.value.description ?? null,
      sku:
        typeof body.sku === "string" && body.sku.trim()
          ? body.sku.trim()
          : null,
      price: catalog.value.price,
      category_id: catalog.value.category_id ?? null,
      images: catalog.value.images ?? [],
      tags: tagsForStatus(catalog.value.tags ?? [], requestedStatus),
      stock_count: total,
      low_stock_threshold: Math.max(0, Number(body.low_stock_threshold ?? 5)),
      in_stock: requestedStatus === "out_of_stock" ? false : total > 0,
    };

    const preparedVariants = variants.map((variant) => ({
      size: variant.size || null,
      material: variant.material || null,
      sku: variant.sku,
      stock_count: Math.max(0, Number(variant.stock_count || 0)),
    }));
    const { data: createdId, error } = await supabase.rpc(
      "create_catalog_product",
      {
        p_product: payload,
        p_variants: preparedVariants,
      },
    );
    if (error) throw new Error(error.message);
    if (!createdId) throw new Error("Failed to create product");

    const { data: fullProduct, error: loadError } = await supabase
      .from("products")
      .select(productSelect)
      .eq("id", createdId)
      .single();
    if (loadError) throw loadError;

    return NextResponse.json({ product: fullProduct }, { headers: noStore });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to create product",
      },
      { status: 500 },
    );
  }
}

export async function PUT(req: Request) {
  try {
    const authError = await requireAdmin(req);
    if (authError) return authError;

    const { id, variants, ...updates } = (await req.json()) as Record<
      string,
      unknown
    > & { id?: string; variants?: VariantPayload[] };
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
    const supabase = createAdminClient();
    const catalog = readCatalogWrite(updates);
    if (!catalog.ok) {
      return NextResponse.json(
        { error: catalog.error },
        { status: 400, headers: noStore },
      );
    }
    if (catalog.value.slug && isHiddenPaymentTestListing(catalog.value.slug)) {
      return hiddenProductResponse();
    }

    let parsedVariants = Array.isArray(variants)
      ? (variants as VariantPayload[])
      : undefined;
    const requestedStatus =
      typeof updates.status === "string" && isCatalogStatus(updates.status)
        ? updates.status
        : null;

    const { data: snapshot, error: snapshotError } = await supabase
      .from("products")
      .select(
        "slug, name, description, price, category_id, images, tags, sku, stock_count, low_stock_threshold, in_stock, product_variants(id, size, material, sku, stock_count)",
      )
      .eq("id", id)
      .single();
    if (snapshotError) throw snapshotError;
    if (isHiddenPaymentTestListing(snapshot.slug))
      return hiddenProductResponse();

    const hasSavedVariants = Boolean(snapshot.product_variants?.length);
    if (parsedVariants) {
      const savedStock = new Map(
        (snapshot.product_variants ?? [])
          .filter((variant) => variant.id)
          .map((variant) => [
            variant.id as string,
            Number(variant.stock_count ?? 0),
          ]),
      );
      parsedVariants = parsedVariants.map((variant) => {
        if (
          !variant.id ||
          !hasOwn(variant, "stock_count") ||
          hasOwn(variant, "expected_stock_count")
        ) {
          return variant;
        }
        const expected = savedStock.get(variant.id);
        if (expected === undefined) return variant;
        return { ...variant, expected_stock_count: expected };
      });
    }
    const patch: Record<string, unknown> = { ...catalog.value };
    if (hasOwn(updates, "sku")) {
      patch.sku =
        typeof updates.sku === "string" && updates.sku.trim()
          ? updates.sku.trim()
          : null;
    }
    if (hasOwn(updates, "low_stock_threshold")) {
      patch.low_stock_threshold = Math.max(
        0,
        Number(updates.low_stock_threshold ?? 5),
      );
    }
    const removingVariants =
      parsedVariants !== undefined && parsedVariants.length === 0;
    if (
      (removingVariants || !hasSavedVariants) &&
      hasOwn(updates, "stock_count") &&
      !parsedVariants?.length
    ) {
      patch.stock_count = Math.max(0, Number(updates.stock_count ?? 0));
      patch.expected_stock_count = hasOwn(updates, "expected_stock_count")
        ? Number(updates.expected_stock_count ?? 0)
        : Number(snapshot.stock_count ?? 0);
    } else if (hasSavedVariants && hasOwn(updates, "stock_count")) {
      patch.reconcile_variant_stock = true;
    }
    if (requestedStatus) {
      const currentTags = Array.isArray(updates.tags)
        ? updates.tags.filter((tag): tag is string => typeof tag === "string")
        : Array.isArray(snapshot.tags)
          ? snapshot.tags
          : [];
      patch.tags = tagsForStatus(currentTags, requestedStatus);
      patch.in_stock = requestedStatus !== "out_of_stock";
    } else if (hasOwn(updates, "in_stock")) {
      const inStock = updates.in_stock !== false;
      const currentTags = Array.isArray(updates.tags)
        ? updates.tags.filter((tag): tag is string => typeof tag === "string")
        : Array.isArray(snapshot.tags)
          ? snapshot.tags
          : [];
      patch.tags = tagsForLegacyInStock(currentTags, inStock);
      patch.in_stock = inStock;
    }

    const { error: saveError } = await supabase.rpc("save_catalog_product", {
      p_product_id: id,
      p_patch: patch,
      p_variants: parsedVariants ?? null,
    });
    if (saveError) {
      if (isCatalogConflict(saveError.message)) {
        throw new CatalogConflict(saveError.message);
      }
      throw new Error(saveError.message);
    }

    const { data, error: loadError } = await supabase
      .from("products")
      .select(productSelect)
      .eq("id", id)
      .single();
    if (loadError) throw loadError;
    if (isHiddenPaymentTestListing(data.slug)) return hiddenProductResponse();
    return NextResponse.json({ product: data }, { headers: noStore });
  } catch (err) {
    const status = err instanceof CatalogConflict ? 409 : 500;
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to update product",
      },
      { status, headers: noStore },
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const authError = await requireAdmin(req);
    if (authError) return authError;

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
    const supabase = createAdminClient();
    const { data: existing, error: existingError } = await supabase
      .from("products")
      .select("id, slug")
      .eq("id", id)
      .maybeSingle();
    if (existingError) throw existingError;
    if (!existing || isHiddenPaymentTestListing(existing.slug)) {
      return hiddenProductResponse();
    }
    const { error } = await supabase.rpc("delete_catalog_product", {
      p_product_id: id,
    });
    if (error) {
      if (isCatalogConflict(error.message)) {
        return NextResponse.json(
          { error: error.message },
          { status: 409, headers: noStore },
        );
      }
      throw new Error(error.message);
    }
    return NextResponse.json({ success: true }, { headers: noStore });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to delete product",
      },
      { status: 500 },
    );
  }
}
