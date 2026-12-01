import { products, type Product } from "./products";
import type { ShopEdit } from "@/lib/shop-experience";

// These selections are proposals and must be approved before being published.
export const proposedShopEditIds: Record<ShopEdit, readonly string[]> = {
  women: [
    "red-leopard-jasper-iii",
    "amethyst-xv",
    "silver-iv",
    "blue-lace-agate-pendant",
    "labradorite-pendant",
    "pearl-silver-v",
  ],
  men: [
    "red-leopard-jasper-iii",
    "brown-tourmaline-i",
    "sodalite-viii",
    "silver-iv",
    "labradorite-v",
    "labradorite-pendant",
  ],
};

export function getProposedShopEditProducts(edit: ShopEdit): Product[] {
  return proposedShopEditIds[edit].map((id) => {
    const product = products.find((candidate) => candidate.id === id);
    if (!product) {
      throw new Error(
        `Proposed ${edit} edit references unavailable product ${id}`,
      );
    }

    return product;
  });
}

export function selectProposedShopEdit(
  available: Product[],
  edit: ShopEdit | null,
): Product[] {
  if (!edit) return available;
  const selectedIds = new Set(
    getProposedShopEditProducts(edit).map((product) => product.id),
  );
  return available.filter((product) => selectedIds.has(product.id));
}
