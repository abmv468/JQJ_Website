import { NextResponse } from "next/server";
import {
  readCatalogWrite,
  slugifyProductTitle,
  tagsForStatus,
  type CatalogStatus,
} from "@/lib/admin/catalog";
import { requireAdmin } from "@/lib/auth/require-admin";
import {
  isHiddenPaymentTestListing,
  isManuallyUnavailable,
} from "@/lib/inventory";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

const OPEN_HOLD_STATUSES = new Set([
  "pending",
  "processing",
  "paid",
  "packed",
  "failed",
  "failed_fulfillment",
  "inventory_exception",
]);

const productSelect =
  "id, name, slug, description, sku, price, category_id, images, tags, in_stock, stock_count, low_stock_threshold, created_at, categories(name, slug), product_variants(id, size, material, sku, stock_count)";

interface VariantPayload {
  id?: string;
  size?: string | null;
  material?: string | null;
  sku: string;
  stock_count: number;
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

function hasOwn(value: object, key: string) {
  return Object.prototype.hasOwnProperty.call(value, key);
}

function isCatalogStatus(value: string): value is CatalogStatus {
  return value === "active" || value === "draft" || value === "out_of_stock";
}

async function heldOrderIds(
  supabase: ReturnType<typeof createAdminClient>,
  column: "product_id" | "variant_id",
  id: string,
) {
  const { data, error } = await supabase
    .from("order_items")
    .select("order_id")
    .eq(column, id);
  if (error) throw error;
  const orderIds = [
    ...new Set(
      (data ?? [])
        .map((row) => row.order_id)
        .filter((orderId): orderId is string => typeof orderId === "string"),
    ),
  ];
  if (!orderIds.length) return [];
  const { data: orders, error: orderError } = await supabase
    .from("orders")
    .select("id, status, inventory_reserved")
    .in("id", orderIds);
  if (orderError) throw orderError;
  return (orders ?? [])
    .filter(
      (order) =>
        order.inventory_reserved === true &&
        OPEN_HOLD_STATUSES.has(
          String(order.status ?? "")
            .trim()
            .toLowerCase(),
        ),
    )
    .map((order) => order.id);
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

    const { data, error } = await supabase
      .from("products")
      .insert(payload)
      .select()
      .single();
    if (error) throw error;

    if (variants.length) {
      const preparedVariants = variants.map((variant) => ({
        product_id: data.id,
        size: variant.size || null,
        material: variant.material || null,
        sku: variant.sku,
        stock_count: Math.max(0, Number(variant.stock_count || 0)),
      }));
      const { error: variantError } = await supabase
        .from("product_variants")
        .insert(preparedVariants);
      if (variantError) {
        await supabase.from("products").delete().eq("id", data.id);
        throw variantError;
      }
    }

    const { data: fullProduct, error: loadError } = await supabase
      .from("products")
      .select(productSelect)
      .eq("id", data.id)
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

    const parsedVariants = Array.isArray(variants)
      ? (variants as VariantPayload[])
      : undefined;
    const stockFromVariants = deriveStockFromVariants(parsedVariants);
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

    const variantTotal = (snapshot.product_variants ?? []).reduce(
      (sum, variant) => sum + Math.max(0, Number(variant.stock_count || 0)),
      0,
    );
    const variantsLeftUnchanged = parsedVariants === undefined;
    const hasSavedVariants = Boolean(snapshot.product_variants?.length);
    const counted = stockFromVariants
      ? stockFromVariants.stock_count
      : variantsLeftUnchanged && hasSavedVariants
        ? variantTotal
        : hasOwn(updates, "stock_count")
          ? Math.max(0, Number(updates.stock_count ?? 0))
          : Number(snapshot.stock_count || 0);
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
    if (stockFromVariants) patch.stock_count = stockFromVariants.stock_count;
    else if (
      variantsLeftUnchanged &&
      hasSavedVariants &&
      hasOwn(updates, "stock_count")
    ) {
      patch.stock_count = variantTotal;
    } else if (hasOwn(updates, "stock_count")) {
      patch.stock_count = Math.max(0, Number(updates.stock_count ?? 0));
    }
    if (requestedStatus) {
      const currentTags = Array.isArray(updates.tags)
        ? updates.tags.filter((tag): tag is string => typeof tag === "string")
        : Array.isArray(snapshot.tags)
          ? snapshot.tags
          : [];
      patch.tags = tagsForStatus(currentTags, requestedStatus);
      patch.in_stock = requestedStatus === "out_of_stock" ? false : counted > 0;
    } else if (
      (stockFromVariants || hasOwn(updates, "stock_count")) &&
      !isManuallyUnavailable({
        tags: Array.isArray(snapshot.tags) ? snapshot.tags : [],
      })
    ) {
      patch.in_stock = counted > 0;
    } else if (hasOwn(updates, "in_stock")) {
      patch.in_stock = updates.in_stock !== false && counted > 0;
    }

    if (parsedVariants) {
      const existingIds = new Set(
        (snapshot.product_variants ?? [])
          .map((variant) => variant.id)
          .filter((variantId): variantId is string => Boolean(variantId)),
      );
      const keptIds = new Set(
        parsedVariants
          .map((variant) => variant.id)
          .filter((variantId): variantId is string => {
            return typeof variantId === "string" && existingIds.has(variantId);
          }),
      );
      for (const variantId of existingIds) {
        if (keptIds.has(variantId)) continue;
        if ((await heldOrderIds(supabase, "variant_id", variantId)).length) {
          return NextResponse.json(
            { error: "A variant held by an open order cannot be removed." },
            { status: 409, headers: noStore },
          );
        }
      }
    }

    const insertedVariantIds: string[] = [];
    try {
      if (Object.keys(patch).length) {
        const { error } = await supabase
          .from("products")
          .update(patch)
          .eq("id", id);
        if (error) throw error;
      }

      if (parsedVariants) {
        const existingIds = new Set(
          (snapshot.product_variants ?? [])
            .map((variant) => variant.id)
            .filter((variantId): variantId is string => Boolean(variantId)),
        );
        const kept = new Set<string>();
        for (const variant of parsedVariants) {
          const row = {
            size: variant.size || null,
            material: variant.material || null,
            sku: variant.sku,
            stock_count: Math.max(0, Number(variant.stock_count || 0)),
          };
          if (variant.id && existingIds.has(variant.id)) {
            kept.add(variant.id);
            const { error } = await supabase
              .from("product_variants")
              .update(row)
              .eq("id", variant.id);
            if (error) throw error;
          } else {
            const { data: inserted, error } = await supabase
              .from("product_variants")
              .insert({ ...row, product_id: id })
              .select("id")
              .single();
            if (error) throw error;
            if (inserted?.id) insertedVariantIds.push(inserted.id);
          }
        }
        const removedIds = [...existingIds].filter(
          (variantId) => !kept.has(variantId),
        );
        if (removedIds.length) {
          const { error } = await supabase
            .from("product_variants")
            .delete()
            .in("id", removedIds);
          if (error) throw error;
        }
      }
    } catch (mutationError) {
      await supabase
        .from("products")
        .update({
          slug: snapshot.slug,
          name: snapshot.name,
          description: snapshot.description,
          price: snapshot.price,
          category_id: snapshot.category_id,
          images: snapshot.images,
          tags: snapshot.tags,
          sku: snapshot.sku,
          stock_count: snapshot.stock_count,
          low_stock_threshold: snapshot.low_stock_threshold,
          in_stock: snapshot.in_stock,
        })
        .eq("id", id);

      if (parsedVariants) {
        for (const variant of snapshot.product_variants ?? []) {
          if (!variant.id) continue;
          await supabase
            .from("product_variants")
            .update({ sku: `restore-${variant.id}` })
            .eq("id", variant.id);
        }
        for (const variant of snapshot.product_variants ?? []) {
          if (!variant.id) continue;
          await supabase
            .from("product_variants")
            .update({
              size: variant.size,
              material: variant.material,
              sku: variant.sku,
              stock_count: variant.stock_count,
            })
            .eq("id", variant.id);
        }
        if (insertedVariantIds.length) {
          await supabase
            .from("product_variants")
            .delete()
            .in("id", insertedVariantIds);
        }
      }

      throw mutationError;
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
    if ((await heldOrderIds(supabase, "product_id", id)).length) {
      return NextResponse.json(
        {
          error: "This product is held by an open order and cannot be deleted.",
        },
        { status: 409, headers: noStore },
      );
    }
    const { error } = await supabase.from("products").delete().eq("id", id);
    if (error) throw error;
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
