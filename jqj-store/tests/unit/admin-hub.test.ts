import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  catalogStatus,
  countLowStockAlerts,
  countPendingOrders,
  filterCatalogProducts,
  isLowStockAlert,
  readCatalogWrite,
  slugifyProductTitle,
  moduleDirtyAfterLeave,
  tagsForStatus,
  visibleAdminProducts,
} from "@/lib/admin/catalog";
import { sniffImageType, validateImageUpload } from "@/lib/admin/media";
import { adminAccessRedirect } from "@/lib/auth/admin-access";
import { isAdminRole, readAdminRoleEmail } from "@/lib/auth/admin-role";
import {
  draftOpenAction,
  productDraftIsModified,
} from "@/components/admin/ProductCatalog";
import { PAYMENT_TEST_SLUG, paymentTestListingHidden } from "@/data/products";
import {
  DEFAULT_HERO,
  heroIsCustomized,
  normalizeHeroDraft,
  validateHeroDestination,
  validateHeroHeadline,
} from "@/lib/storefront/hero-content";
import {
  heroPaths,
  publishHero,
  readStorefrontHero,
  saveHeroImage,
} from "@/lib/storefront/hero-file";

const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xd9]);
const png = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00,
]);

describe("admin hub surface", () => {
  const root = process.cwd();
  const page = readFileSync(path.join(root, "app/admin/page.tsx"), "utf8");
  const hero = readFileSync(
    path.join(root, "components/admin/HeroManager.tsx"),
    "utf8",
  );
  const catalog = readFileSync(
    path.join(root, "components/admin/ProductCatalog.tsx"),
    "utf8",
  );

  it("keeps the four modules, KPI names, and immediate sign-in redirect", () => {
    expect(page).toContain('label: "Dashboard"');
    expect(page).toContain('label: "Hero"');
    expect(page).toContain('label: "Products"');
    expect(page).toContain('label: "Orders"');
    expect(page).toContain("Total Revenue");
    expect(page).toContain("Pending Orders");
    expect(page).toContain("Total Products");
    expect(page).toContain("Low Stock Alerts");
    expect(page).toContain('router.replace("/auth/login?next=/admin")');
    expect(page).toContain('router.replace("/")');
    expect(page).not.toContain("window.confirm");
    expect(hero).toContain("Update Hero");
    expect(hero).toContain("Publish");
    expect(catalog).toContain("+ Add New Product");
    expect(catalog).toContain("Delete product");
    expect(catalog).toContain('role="dialog"');
  });
});

describe("admin role gate", () => {
  it("treats only the configured mailbox as the admin role", () => {
    expect(readAdminRoleEmail({ ADMIN_EMAIL: "  Admin@Example.com " })).toBe(
      "admin@example.com",
    );
    expect(readAdminRoleEmail({ ADMIN_EMAIL: "   " })).toBeNull();
    expect(isAdminRole("Admin@Example.com", "admin@example.com")).toBe(true);
    expect(isAdminRole("shopper@example.com", "admin@example.com")).toBe(false);
    expect(isAdminRole("admin@example.com", null)).toBe(false);
    expect(isAdminRole(null, "admin@example.com")).toBe(false);
  });

  it("redirects signed-out and non-admin visitors away from /admin", () => {
    expect(
      adminAccessRedirect({
        pathname: "/admin",
        email: null,
        adminEmail: "admin@example.com",
      }),
    ).toBe("/auth/login?next=%2Fadmin");
    expect(
      adminAccessRedirect({
        pathname: "/admin",
        email: "shopper@example.com",
        adminEmail: "admin@example.com",
      }),
    ).toBe("/");
    expect(
      adminAccessRedirect({
        pathname: "/admin",
        email: "admin@example.com",
        adminEmail: "admin@example.com",
      }),
    ).toBeNull();
    expect(
      adminAccessRedirect({
        pathname: "/account",
        email: null,
        adminEmail: "admin@example.com",
      }),
    ).toBeNull();
  });
});

describe("admin catalog metrics", () => {
  const hidden = {
    id: "hidden",
    slug: PAYMENT_TEST_SLUG,
    name: "Payment test — do not ship",
    stock_count: 1,
    in_stock: true,
    price: 1,
    tags: [],
  };
  const bracelet = {
    id: "bracelet",
    slug: "amethyst-bracelet-xv",
    name: "Amethyst Bracelet XV",
    stock_count: 4,
    in_stock: true,
    price: 100,
    tags: [],
    categories: { name: "Bracelets", slug: "bracelets" },
  };
  const draft = {
    id: "draft",
    slug: "studio-draft",
    name: "Studio Draft",
    stock_count: 8,
    in_stock: true,
    price: 80,
    tags: ["draft"],
    categories: { name: "Necklaces", slug: "necklaces" },
  };

  it("keeps the payment-test listing out of tables, counts, and low-stock alerts", () => {
    expect(paymentTestListingHidden).toBe(true);
    expect(
      visibleAdminProducts([hidden, bracelet]).map((product) => product.slug),
    ).toEqual(["amethyst-bracelet-xv"]);
    expect(isLowStockAlert(hidden)).toBe(false);
    expect(isLowStockAlert(bracelet)).toBe(true);
    expect(countLowStockAlerts([hidden, bracelet, draft])).toBe(1);
    expect(
      filterCatalogProducts([hidden, bracelet, draft], { search: "pay" }),
    ).toEqual([]);
  });

  it("filters by search, category, and status", () => {
    expect(catalogStatus(bracelet)).toBe("active");
    expect(catalogStatus(draft)).toBe("draft");
    expect(
      catalogStatus({ ...bracelet, stock_count: 0, in_stock: false }),
    ).toBe("out_of_stock");
    expect(tagsForStatus(["limited", "draft"], "active")).toEqual(["limited"]);
    expect(tagsForStatus(["limited"], "draft")).toEqual(["limited", "draft"]);
    expect(
      filterCatalogProducts([bracelet, draft], {
        search: "amethyst",
        category: "bracelets",
        status: "active",
      }).map((product) => product.id),
    ).toEqual(["bracelet"]);
    expect(
      countPendingOrders([{ status: "pending" }, { status: "Paid" }]),
    ).toBe(1);
  });

  it("rejects unsafe catalog images and empty titles", () => {
    expect(slugifyProductTitle("Pearl — Silver Necklace")).toBe(
      "pearl-silver-necklace",
    );
    expect(readCatalogWrite({ name: "  " })).toEqual({
      ok: false,
      error: "Enter a product title.",
    });
    expect(
      readCatalogWrite({ images: ["https://evil.example/a.jpg"] }),
    ).toEqual({
      ok: false,
      error: "Use images uploaded to this store.",
    });
    expect(
      readCatalogWrite({
        name: "Pearl",
        price: "12.5",
        images: ["/uploads/products/pearl.jpg"],
      }),
    ).toMatchObject({
      ok: true,
      value: {
        name: "Pearl",
        price: 12.5,
        images: ["/uploads/products/pearl.jpg"],
      },
    });
  });
});

describe("hero publish validation", () => {
  it("accepts jpg, png, and webp bytes and rejects other files and oversized uploads", () => {
    expect(sniffImageType(jpeg)).toBe("jpg");
    expect(sniffImageType(png)).toBe("png");
    const webp = new Uint8Array(12);
    webp.set([0x52, 0x49, 0x46, 0x46], 0);
    webp.set([0x57, 0x45, 0x42, 0x50], 8);
    expect(validateImageUpload(webp)).toEqual({ ok: true, ext: "webp" });
    expect(validateImageUpload(Uint8Array.from([0x00, 0x01]))).toMatchObject({
      ok: false,
    });
    expect(
      validateImageUpload(new Uint8Array(5 * 1024 * 1024 + 1)),
    ).toMatchObject({
      ok: false,
      error: "Image must be 5MB or smaller.",
    });
  });

  it("checks the headline and destination before a publish", () => {
    expect(validateHeroHeadline("  ")).toBe("Enter a headline.");
    expect(validateHeroHeadline("a".repeat(121))).toMatch(/120/);
    expect(validateHeroDestination("/new")).toBeNull();
    expect(validateHeroDestination("javascript:alert(1)")).toMatch(/site path/);
    expect(validateHeroDestination("//evil.example")).toMatch(/site path/);
    expect(
      normalizeHeroDraft({
        headline: "Natural Stones. Cultured Design.",
        ctaHref: "/new",
        imageUrl: "/products/hero-image.jpg",
        updatedAt: null,
      }).ok,
    ).toBe(true);
    expect(heroIsCustomized(DEFAULT_HERO)).toBe(false);
  });

  it("writes a preview hero file and reads it back", () => {
    const root = mkdtempSync(path.join(tmpdir(), "jqj-hero-"));
    const paths = heroPaths(root);
    const imageUrl = saveHeroImage(jpeg, paths);
    expect(imageUrl).toMatch(/^\/uploads\/hero\/.+\.jpg$/);
    const hero = publishHero(
      {
        headline: "A quieter opening",
        ctaHref: "/bracelets",
        imageUrl,
      },
      paths,
    );
    expect(readStorefrontHero(paths)).toEqual(hero);
    expect(heroIsCustomized(hero)).toBe(true);
    expect(readFileSync(paths.dataFile, "utf8")).toContain("A quieter opening");
    expect(readStorefrontHero(heroPaths(path.join(root, "missing")))).toEqual(
      DEFAULT_HERO,
    );
  });

  it("treats an edited product form as discardable and a fresh form as clean", () => {
    const product = {
      id: "prod-1",
      name: "Bracelet",
      slug: "bracelet",
      price: 10,
      sku: null,
      stock_count: 2,
      in_stock: true,
      low_stock_threshold: 5,
      images: [],
      tags: [],
      product_variants: [],
    };
    const draft = {
      id: "prod-1",
      name: "Bracelet",
      description: "",
      price: "10",
      category_id: "",
      stock_count: "2",
      low_stock_threshold: "5",
      sku: "",
      status: "active" as const,
      images: [] as string[],
      tags: [] as string[],
      variants: [],
    };
    expect(productDraftIsModified(draft, product)).toBe(false);
    expect(
      draftOpenAction({
        editing: true,
        currentId: "prod-1",
        nextId: "prod-1",
        modified: true,
      }),
    ).toBe("keep");
    expect(
      draftOpenAction({
        editing: true,
        currentId: "prod-1",
        nextId: "prod-2",
        modified: true,
      }),
    ).toBe("confirm");
    expect(
      moduleDirtyAfterLeave({ hero: true, products: true }, "products"),
    ).toEqual({ hero: true, products: false });
    expect(
      moduleDirtyAfterLeave({ hero: true, products: false }, "hero"),
    ).toEqual({ hero: false, products: false });
    expect(
      productDraftIsModified({ ...draft, name: "Bracelet renamed" }, product),
    ).toBe(true);
    expect(
      productDraftIsModified(
        {
          ...draft,
          id: null,
          name: "",
          price: "",
          stock_count: "0",
        },
        null,
      ),
    ).toBe(false);
  });
});
