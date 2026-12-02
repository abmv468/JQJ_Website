import { beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE, GET, PUT } from "@/app/api/admin/products/route";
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
});
