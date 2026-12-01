import { describe, expect, it } from "vitest";
import {
  getProposedShopEditProducts,
  proposedShopEditIds,
  selectProposedShopEdit,
} from "@/data/proposed-shop-edits";
import {
  PAYMENT_TEST_SLUG,
  paymentTestListingHidden,
  products,
} from "@/data/products";

describe("proposed shop edits", () => {
  it("uses only distinct, public products for each proposal", () => {
    const publicIds = new Set(products.map((product) => product.id));
    for (const edit of ["women", "men"] as const) {
      const selected = getProposedShopEditProducts(edit);
      expect(selected.map((product) => product.id)).toEqual(
        proposedShopEditIds[edit],
      );
      expect(new Set(selected.map((product) => product.id)).size).toBe(
        selected.length,
      );
      expect(selected.every((product) => publicIds.has(product.id))).toBe(true);
      expect(
        selected.some((product) => product.slug === PAYMENT_TEST_SLUG),
      ).toBe(false);
    }
    expect(paymentTestListingHidden).toBe(true);
  });

  it("allows products in both proposals and keeps the full catalog unchanged", () => {
    const catalogBefore = products.map((product) => product.id);
    const women = new Set(proposedShopEditIds.women);
    expect(proposedShopEditIds.men.filter((id) => women.has(id))).toEqual([
      "red-leopard-jasper-iii",
      "silver-iv",
      "labradorite-pendant",
    ]);
    getProposedShopEditProducts("women");
    getProposedShopEditProducts("men");
    expect(products.map((product) => product.id)).toEqual(catalogBefore);
  });

  it("intersects an edit with the supplied catalog without changing shop-all", () => {
    const bracelets = products.filter(
      (product) => product.category === "bracelets",
    );
    const selected = selectProposedShopEdit(bracelets, "women");
    expect(selected.every((product) => product.category === "bracelets")).toBe(
      true,
    );
    expect(selected.map((product) => product.id)).toEqual([
      "red-leopard-jasper-iii",
      "amethyst-xv",
      "silver-iv",
    ]);
    expect(selectProposedShopEdit(products, null)).toEqual(products);
  });
});
