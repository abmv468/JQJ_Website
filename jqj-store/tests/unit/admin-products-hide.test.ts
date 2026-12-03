import { beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE, GET, POST, PUT } from "@/app/api/admin/products/route";
import { PAYMENT_TEST_SLUG, paymentTestListingHidden } from "@/data/products";
import {
  createCheckoutDb,
  setActiveDb,
  type MemoryDb,
} from "../helpers/memory-db";

vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    auth: {
      getUser: async (token: string) => {
        if (token === "admin-token") {
          return {
            data: { user: { email: "admin@example.com" } },
            error: null,
          };
        }
        return { data: { user: null }, error: { message: "invalid" } };
      },
    },
  }),
}));

function adminRequest(url: string, init?: RequestInit) {
  return new Request(url, {
    ...init,
    headers: {
      authorization: "Bearer admin-token",
      "content-type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
}

describe("admin product listing hide", () => {
  let db: MemoryDb;

  beforeEach(() => {
    db = createCheckoutDb();
    setActiveDb(db);
    process.env.ADMIN_EMAIL = "admin@example.com";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-key";
    db.seed("products", [
      {
        id: "paytest",
        slug: PAYMENT_TEST_SLUG,
        name: "Payment test — do not ship",
        price: 1,
        stock_count: 1,
        in_stock: true,
        low_stock_threshold: 1,
        sku: "JQJ-PAYTEST-001",
      },
    ]);
  });

  it("omits the hidden payment-test listing from the admin catalog", async () => {
    expect(paymentTestListingHidden).toBe(true);
    const response = await GET(
      adminRequest("http://localhost:3000/api/admin/products"),
    );
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(
      body.products.map((product: { slug: string }) => product.slug),
    ).toEqual(["amethyst-bracelet-xv"]);
    expect(JSON.stringify(body)).not.toContain(PAYMENT_TEST_SLUG);
    expect(JSON.stringify(body)).not.toContain("JQJ-PAYTEST-001");
  });

  it("does not update or delete the hidden listing", async () => {
    const update = await PUT(
      adminRequest("http://localhost:3000/api/admin/products", {
        method: "PUT",
        body: JSON.stringify({
          id: "paytest",
          name: "Visible now",
          stock_count: 9,
          in_stock: true,
        }),
      }),
    );
    expect(update.status).toBe(404);
    expect(
      db.rowsOf("products").find((row) => row.id === "paytest"),
    ).toMatchObject({
      slug: PAYMENT_TEST_SLUG,
      stock_count: 1,
    });

    const remove = await DELETE(
      adminRequest("http://localhost:3000/api/admin/products?id=paytest"),
    );
    expect(remove.status).toBe(404);
    expect(db.rowsOf("products").some((row) => row.id === "paytest")).toBe(
      true,
    );
  });

  it("does not rewrite stock or variant ids on a metadata save", async () => {
    db.seed("product_variants", [
      {
        id: "var-1",
        product_id: "prod-amethyst",
        sku: "JQJ-AMETH-XV-S",
        stock_count: 4,
        size: "Small",
        material: null,
      },
    ]);
    const response = await PUT(
      adminRequest("http://localhost:3000/api/admin/products", {
        method: "PUT",
        body: JSON.stringify({
          id: "prod-amethyst",
          name: "Amethyst Bracelet",
          status: "active",
        }),
      }),
    );
    expect(response.status).toBe(200);
    expect(
      db.rowsOf("products").find((row) => row.id === "prod-amethyst"),
    ).toMatchObject({
      name: "Amethyst Bracelet",
      stock_count: 5,
    });
    expect(db.rowsOf("product_variants")[0]).toMatchObject({
      id: "var-1",
      stock_count: 4,
    });
  });

  it("updates an existing variant in place", async () => {
    db.seed("product_variants", [
      {
        id: "var-1",
        product_id: "prod-amethyst",
        sku: "JQJ-AMETH-XV-S",
        stock_count: 2,
        size: "Small",
        material: null,
      },
    ]);
    const response = await PUT(
      adminRequest("http://localhost:3000/api/admin/products", {
        method: "PUT",
        body: JSON.stringify({
          id: "prod-amethyst",
          status: "active",
          variants: [
            {
              id: "var-1",
              sku: "JQJ-AMETH-XV-S",
              stock_count: 2,
              size: "Small",
              material: null,
            },
          ],
        }),
      }),
    );
    expect(response.status).toBe(200);
    expect(db.rowsOf("product_variants").map((row) => row.id)).toEqual([
      "var-1",
    ]);
    expect(
      db.rowsOf("products").find((row) => row.id === "prod-amethyst")?.in_stock,
    ).toBe(true);
  });

  it("refuses to delete a product held by an open reservation", async () => {
    db.seed("orders", [
      {
        id: "order-held",
        status: "pending",
        total_amount: 10,
        refunded_amount: 0,
        inventory_reserved: true,
      },
    ]);
    db.seed("order_items", [
      {
        id: "line-1",
        order_id: "order-held",
        product_id: "prod-amethyst",
        quantity: 1,
        price_at_purchase: 10,
      },
    ]);
    const response = await DELETE(
      adminRequest("http://localhost:3000/api/admin/products?id=prod-amethyst"),
    );
    expect(response.status).toBe(409);
    expect(
      db.rowsOf("products").some((row) => row.id === "prod-amethyst"),
    ).toBe(true);
  });

  it("keeps a paid reservation from releasing its product", async () => {
    db.seed("orders", [
      {
        id: "order-paid",
        status: "paid",
        total_amount: 10,
        refunded_amount: 0,
        inventory_reserved: true,
      },
    ]);
    db.seed("order_items", [
      {
        id: "line-paid",
        order_id: "order-paid",
        product_id: "prod-amethyst",
        quantity: 1,
        price_at_purchase: 10,
      },
    ]);
    const response = await DELETE(
      adminRequest("http://localhost:3000/api/admin/products?id=prod-amethyst"),
    );
    expect(response.status).toBe(409);
    expect(
      db.rowsOf("products").some((row) => row.id === "prod-amethyst"),
    ).toBe(true);
  });

  it("lets a fulfilled order release its product", async () => {
    db.seed("orders", [
      {
        id: "order-delivered",
        status: "delivered",
        total_amount: 10,
        refunded_amount: 0,
        inventory_reserved: true,
      },
    ]);
    db.seed("order_items", [
      {
        id: "line-delivered",
        order_id: "order-delivered",
        product_id: "prod-amethyst",
        quantity: 1,
        price_at_purchase: 10,
      },
    ]);
    const response = await DELETE(
      adminRequest("http://localhost:3000/api/admin/products?id=prod-amethyst"),
    );
    expect(response.status).toBe(200);
    expect(
      db.rowsOf("products").some((row) => row.id === "prod-amethyst"),
    ).toBe(false);
  });

  it("marks a replenished base product in stock again", async () => {
    db.seed("products", []);
    const rows = db.rowsOf("products");
    const target = rows.find((row) => row.id === "prod-amethyst");
    if (target) {
      target.stock_count = 0;
      target.in_stock = false;
    }
    const response = await PUT(
      adminRequest("http://localhost:3000/api/admin/products", {
        method: "PUT",
        body: JSON.stringify({ id: "prod-amethyst", stock_count: 5 }),
      }),
    );
    expect(response.status).toBe(200);
    expect(
      db.rowsOf("products").find((row) => row.id === "prod-amethyst"),
    ).toMatchObject({ stock_count: 5, in_stock: true });
  });

  it("keeps a legacy in_stock change on the unavailable tag", async () => {
    db.rowsOf("products")
      .filter((row) => row.id === "prod-amethyst")
      .forEach((row) => {
        row.tags = ["limited", "draft"];
        row.in_stock = true;
      });
    const hide = await PUT(
      adminRequest("http://localhost:3000/api/admin/products", {
        method: "PUT",
        body: JSON.stringify({ id: "prod-amethyst", in_stock: false }),
      }),
    );
    expect(hide.status).toBe(200);
    expect(
      db.rowsOf("products").find((row) => row.id === "prod-amethyst"),
    ).toMatchObject({
      in_stock: false,
      tags: ["limited", "draft", "unavailable"],
    });

    const show = await PUT(
      adminRequest("http://localhost:3000/api/admin/products", {
        method: "PUT",
        body: JSON.stringify({ id: "prod-amethyst", in_stock: true }),
      }),
    );
    expect(show.status).toBe(200);
    expect(
      db.rowsOf("products").find((row) => row.id === "prod-amethyst"),
    ).toMatchObject({
      in_stock: true,
      tags: ["limited", "draft"],
    });
  });

  it("keeps a manual out-of-stock mark on the product tags", async () => {
    const response = await PUT(
      adminRequest("http://localhost:3000/api/admin/products", {
        method: "PUT",
        body: JSON.stringify({ id: "prod-amethyst", status: "out_of_stock" }),
      }),
    );
    expect(response.status).toBe(200);
    expect(
      db.rowsOf("products").find((row) => row.id === "prod-amethyst"),
    ).toMatchObject({
      stock_count: 5,
      tags: ["unavailable"],
    });
  });

  it("applies a status change to the locked tags and keeps tags added since the snapshot", async () => {
    db.rowsOf("products")
      .filter((row) => row.id === "prod-amethyst")
      .forEach((row) => {
        row.tags = ["limited", "seasonal", "draft"];
      });
    const response = await PUT(
      adminRequest("http://localhost:3000/api/admin/products", {
        method: "PUT",
        body: JSON.stringify({
          id: "prod-amethyst",
          status: "active",
          tags: ["limited"],
        }),
      }),
    );
    expect(response.status).toBe(200);
    const save = db.rpcCalls.find((call) => call.fn === "save_catalog_product");
    expect(save?.args.p_patch).not.toHaveProperty("tags");
    expect(save?.args.p_patch).toMatchObject({ catalog_status: "active" });
    expect(
      db.rowsOf("products").find((row) => row.id === "prod-amethyst")?.tags,
    ).toEqual(["limited", "seasonal"]);
  });

  it("does not replace a variant total with an independent parent count", async () => {
    db.seed("product_variants", [
      {
        id: "var-1",
        product_id: "prod-amethyst",
        sku: "JQJ-AMETH-XV-S",
        stock_count: 4,
        size: "Small",
        material: null,
      },
    ]);
    const response = await PUT(
      adminRequest("http://localhost:3000/api/admin/products", {
        method: "PUT",
        body: JSON.stringify({
          id: "prod-amethyst",
          stock_count: 0,
          status: "active",
        }),
      }),
    );
    expect(response.status).toBe(200);
    expect(
      db.rowsOf("products").find((row) => row.id === "prod-amethyst"),
    ).toMatchObject({ stock_count: 4, in_stock: true });
  });

  it("rejects removal of a held variant before deleting it", async () => {
    db.seed("product_variants", [
      {
        id: "var-1",
        product_id: "prod-amethyst",
        sku: "JQJ-AMETH-XV-S",
        stock_count: 2,
        size: "Small",
        material: null,
      },
    ]);
    db.seed("orders", [
      {
        id: "order-open",
        status: "pending",
        total_amount: 10,
        refunded_amount: 0,
        inventory_reserved: true,
      },
    ]);
    db.seed("order_items", [
      {
        id: "line-open",
        order_id: "order-open",
        product_id: "prod-amethyst",
        variant_id: "var-1",
        quantity: 1,
        price_at_purchase: 10,
      },
    ]);
    const response = await PUT(
      adminRequest("http://localhost:3000/api/admin/products", {
        method: "PUT",
        body: JSON.stringify({ id: "prod-amethyst", variants: [] }),
      }),
    );
    expect(response.status).toBe(409);
    expect(db.rowsOf("product_variants").map((row) => row.id)).toEqual([
      "var-1",
    ]);
    expect(
      db.rowsOf("order_items").find((row) => row.id === "line-open")
        ?.variant_id,
    ).toBe("var-1");
  });

  it("rolls a failed variant save back to the previous rows", async () => {
    db.seed("product_variants", [
      {
        id: "var-a",
        product_id: "prod-amethyst",
        sku: "sku-a",
        stock_count: 2,
        size: "Small",
        material: null,
      },
      {
        id: "var-b",
        product_id: "prod-amethyst",
        sku: "sku-b",
        stock_count: 3,
        size: "Medium",
        material: null,
      },
    ]);
    db.failWhen = (table, op) =>
      table === "product_variants" && op === "insert"
        ? { message: "insert failed", code: "XX000", details: null, hint: null }
        : null;

    const response = await PUT(
      adminRequest("http://localhost:3000/api/admin/products", {
        method: "PUT",
        body: JSON.stringify({
          id: "prod-amethyst",
          name: "Renamed during a failed save",
          variants: [
            {
              id: "var-a",
              sku: "sku-c",
              stock_count: 2,
              size: "Small",
              material: null,
            },
            {
              id: "var-b",
              sku: "sku-a",
              stock_count: 3,
              size: "Medium",
              material: null,
            },
            { sku: "sku-new", stock_count: 1, size: "Large", material: null },
          ],
        }),
      }),
    );

    expect(response.status).toBe(500);
    expect(
      db.rowsOf("products").find((row) => row.id === "prod-amethyst"),
    ).toMatchObject({
      name: "Amethyst Bracelet XV (5mm)",
    });
    expect(
      db
        .rowsOf("product_variants")
        .map((row) => ({
          id: row.id,
          sku: row.sku,
          stock_count: row.stock_count,
        }))
        .sort((left, right) => String(left.id).localeCompare(String(right.id))),
    ).toEqual([
      { id: "var-a", sku: "sku-a", stock_count: 2 },
      { id: "var-b", sku: "sku-b", stock_count: 3 },
    ]);
  });

  it("keeps a stocked product available after its last variant is removed", async () => {
    db.seed("product_variants", [
      {
        id: "var-empty",
        product_id: "prod-amethyst",
        sku: "sku-empty",
        stock_count: 0,
        size: "Small",
        material: null,
      },
    ]);
    const response = await PUT(
      adminRequest("http://localhost:3000/api/admin/products", {
        method: "PUT",
        body: JSON.stringify({
          id: "prod-amethyst",
          status: "active",
          stock_count: 5,
          variants: [],
        }),
      }),
    );
    expect(response.status).toBe(200);
    expect(db.rowsOf("product_variants")).toEqual([]);
    expect(
      db.rowsOf("products").find((row) => row.id === "prod-amethyst"),
    ).toMatchObject({ stock_count: 5, in_stock: true });
  });

  it("refuses deletion while checkout holds the product lock", async () => {
    db.seed("orders", [
      {
        id: "order-open",
        status: "pending",
        total_amount: 10,
        refunded_amount: 0,
        inventory_reserved: false,
      },
    ]);
    let deleteStatus = 0;
    db.duringCatalogLock = async () => {
      const response = await DELETE(
        adminRequest(
          "http://localhost:3000/api/admin/products?id=prod-amethyst",
        ),
      );
      deleteStatus = response.status;
    };

    const reservation = await db.rpc("reserve_order_inventory", {
      p_order_id: "order-open",
      order_items: [
        { product_id: "prod-amethyst", variant_id: null, quantity: 1 },
      ],
      p_lines: [
        {
          product_id: "prod-amethyst",
          variant_id: null,
          product_name: "Amethyst Bracelet XV (5mm)",
          sku: "JQJ-AMETH-XV",
          quantity: 1,
          price_at_purchase: 100,
        },
      ],
    });

    expect(reservation.error).toBeNull();
    expect(deleteStatus).toBe(409);
    expect(
      db.rowsOf("products").some((row) => row.id === "prod-amethyst"),
    ).toBe(true);
    expect(db.rowsOf("products")[0].stock_count).toBe(4);
    expect(db.rowsOf("order_items")[0]).toMatchObject({
      product_id: "prod-amethyst",
      quantity: 1,
    });
    expect(db.rowsOf("orders")[0].inventory_reserved).toBe(true);
  });

  it("keeps a reserved variant quantity when only its sku changes", async () => {
    db.seed("product_variants", [
      {
        id: "var-1",
        product_id: "prod-amethyst",
        sku: "JQJ-AMETH-XV-S",
        stock_count: 1,
        size: "Small",
        material: null,
      },
    ]);
    const response = await PUT(
      adminRequest("http://localhost:3000/api/admin/products", {
        method: "PUT",
        body: JSON.stringify({
          id: "prod-amethyst",
          variants: [
            {
              id: "var-1",
              sku: "JQJ-AMETH-XV-M",
              size: "Small",
              material: null,
            },
          ],
        }),
      }),
    );
    expect(response.status).toBe(200);
    expect(db.rowsOf("product_variants")[0]).toMatchObject({
      id: "var-1",
      sku: "JQJ-AMETH-XV-M",
      stock_count: 1,
    });
  });

  it("rejects a variant quantity that is no longer the edited value", async () => {
    db.seed("product_variants", [
      {
        id: "var-1",
        product_id: "prod-amethyst",
        sku: "JQJ-AMETH-XV-S",
        stock_count: 1,
        size: "Small",
        material: null,
      },
    ]);
    const response = await PUT(
      adminRequest("http://localhost:3000/api/admin/products", {
        method: "PUT",
        body: JSON.stringify({
          id: "prod-amethyst",
          variants: [
            {
              id: "var-1",
              sku: "JQJ-AMETH-XV-S",
              size: "Small",
              material: null,
              stock_count: 4,
              expected_stock_count: 4,
            },
          ],
        }),
      }),
    );
    expect(response.status).toBe(409);
    expect(db.rowsOf("product_variants")[0].stock_count).toBe(1);
  });

  it("does not leave a product behind when creating its variants fails", async () => {
    db.failWhen = (table, op) =>
      table === "product_variants" && op === "insert"
        ? {
            message: "insert failed",
            code: "XX000",
            details: null,
            hint: null,
          }
        : null;
    const before = db.rowsOf("products").map((row) => row.id);
    const response = await POST(
      adminRequest("http://localhost:3000/api/admin/products", {
        method: "POST",
        body: JSON.stringify({
          name: "New bracelet",
          price: 20,
          variants: [{ sku: "NEW-1", stock_count: 3, size: "Small" }],
        }),
      }),
    );
    expect(response.status).toBe(500);
    expect(db.rowsOf("products").map((row) => row.id)).toEqual(before);
    expect(
      db.rowsOf("product_variants").some((row) => row.sku === "NEW-1"),
    ).toBe(false);
  });
});
