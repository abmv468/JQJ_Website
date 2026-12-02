import { NextResponse } from "next/server";
import { readCatalogWrite, slugifyProductTitle } from "@/lib/admin/catalog";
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
      tags: catalog.value.tags ?? [],
      stock_count: stockFromVariants?.stock_count ?? stockCount,
      low_stock_threshold: Math.max(0, Number(body.low_stock_threshold ?? 5)),
      in_stock:
        body.in_stock === false
          ? false
          : (stockFromVariants?.in_stock ??
            (Boolean(body.in_stock) && stockCount > 0)),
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
    const inventoryUpdates = {
      sku:
        typeof updates.sku === "string"
          ? updates.sku || null
          : (updates.sku ?? null),
      stock_count: Math.max(0, Number(updates.stock_count ?? 0)),
      low_stock_threshold: Math.max(
        0,
        Number(updates.low_stock_threshold ?? 5),
      ),
      in_stock: Boolean(updates.in_stock),
    };

    const { data: snapshot, error: snapshotError } = await supabase
      .from("products")
      .select(
        "slug, name, description, price, category_id, images, tags, sku, stock_count, low_stock_threshold, in_stock, product_variants(size, material, sku, stock_count)",
      )
      .eq("id", id)
      .single();
    if (snapshotError) throw snapshotError;
    if (isHiddenPaymentTestListing(snapshot.slug))
      return hiddenProductResponse();

    try {
      const { error } = await supabase
        .from("products")
        .update({
          ...inventoryUpdates,
          ...catalog.value,
          ...(stockFromVariants
            ? { stock_count: stockFromVariants.stock_count }
            : {}),
          in_stock:
            updates.in_stock === false
              ? false
              : (stockFromVariants?.in_stock ?? Boolean(updates.in_stock)),
        })
        .eq("id", id);
      if (error) throw error;

      if (parsedVariants) {
        const { error: deleteError } = await supabase
          .from("product_variants")
          .delete()
          .eq("product_id", id);
        if (deleteError) throw deleteError;

        if (parsedVariants.length) {
          const preparedVariants = parsedVariants.map((variant) => ({
            product_id: id,
            size: variant.size || null,
            material: variant.material || null,
            sku: variant.sku,
            stock_count: Math.max(0, Number(variant.stock_count || 0)),
          }));
          const { error: insertError } = await supabase
            .from("product_variants")
            .insert(preparedVariants);
          if (insertError) throw insertError;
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
        await supabase.from("product_variants").delete().eq("product_id", id);
        if (snapshot.product_variants?.length) {
          await supabase.from("product_variants").insert(
            snapshot.product_variants.map((variant) => ({
              product_id: id,
              size: variant.size,
              material: variant.material,
              sku: variant.sku,
              stock_count: variant.stock_count,
            })),
          );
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
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to update product",
      },
      { status: 500 },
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
