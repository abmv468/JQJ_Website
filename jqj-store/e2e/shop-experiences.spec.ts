import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("**/*", async (route) => {
    if (route.request().resourceType() === "image") {
      await route.abort();
      return;
    }
    await route.continue();
  });
  await page.route("**/api/products/availability?**", async (route) => {
    await route.fulfill({ json: { product: null } });
  });
});

test("experience choices preserve the cart and offer an unfiltered shop", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("link", { name: "Shop women" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Shop men" })).toBeVisible();
  await page.getByRole("link", { name: "Shop women" }).click();
  await expect(page).toHaveURL(/\/women$/);
  await expect(
    page.getByRole("heading", { name: "Jewellery for Women" }),
  ).toBeVisible();
  await expect(page.locator('[data-experience="women"]')).toHaveCount(1);
  await expect(page.locator("main")).toHaveCSS(
    "background-color",
    "rgb(243, 245, 243)",
  );
  await page.keyboard.press("Tab");
  const braceletsLink = page.getByRole("link", { name: "Explore bracelets" });
  await braceletsLink.focus();
  await expect(braceletsLink).toHaveCSS("outline-style", "solid");
  await expect(braceletsLink).toHaveCSS("outline-color", "rgb(32, 53, 50)");
  await expect(
    page
      .getByRole("navigation", { name: "Shop experiences" })
      .getByRole("link", { name: "Women", exact: true }),
  ).toHaveCSS("transition-property", "none");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/bracelets\?experience=women$/);
  await expect(page.getByText("3 items", { exact: true })).toBeVisible();
  await page
    .locator('a[href^="/products/red-leopard-skin-jasper-bracelet-iii"]')
    .first()
    .click();
  await expect(page).toHaveURL(
    /\/products\/red-leopard-skin-jasper-bracelet-iii\?experience=women$/,
  );
  await page.getByRole("button", { name: "Add to Cart" }).click();
  await expect(page.getByRole("heading", { name: "Cart (1)" })).toBeVisible();
  await page.getByRole("button", { name: "Close cart" }).click();
  await page
    .getByRole("navigation", { name: "Shop experiences" })
    .getByRole("link", { name: "Men", exact: true })
    .click();
  await expect(page).toHaveURL(/\/men$/);
  await expect(page.locator('[data-experience="men"]')).toHaveCount(1);
  await page.getByRole("button", { name: "Cart", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Cart (1)" })).toBeVisible();
  await page.getByRole("button", { name: "Close cart" }).click();
  await page
    .getByRole("navigation", { name: "Shop experiences" })
    .getByRole("link", { name: "Shop all" })
    .click();
  await expect(page).toHaveURL(/\/shop$/);
  await expect(page.getByText("9 items", { exact: true })).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "Shop experiences" })
      .getByRole("link", { name: "Shop all" }),
  ).toHaveAttribute("aria-current", "true");
  await expect(page.locator('a[href*="payment-test-do-not-ship"]')).toHaveCount(
    0,
  );
});

test("direct experience URLs survive reload and browser history", async ({
  page,
}) => {
  await page.goto("/bracelets?experience=women", {
    waitUntil: "domcontentloaded",
  });
  await expect(page.locator('[data-experience="women"]')).toHaveCount(1);
  await expect(page.getByText("3 items", { exact: true })).toBeVisible();
  await page
    .getByRole("searchbox", { name: "Search products" })
    .fill("Amethyst");
  await expect(page.getByText("1 items", { exact: true })).toBeVisible();
  await page.getByRole("searchbox", { name: "Search products" }).clear();
  await expect(page.getByText("3 items", { exact: true })).toBeVisible();
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator('[data-experience="women"]')).toHaveCount(1);
  await page
    .getByRole("navigation", { name: "Shop experiences" })
    .getByRole("link", { name: "Men", exact: true })
    .click();
  await expect(page.locator('[data-experience="men"]')).toHaveCount(1);
  await page.goBack();
  await expect(page.locator('[data-experience="women"]')).toHaveCount(1);
  await expect(page).toHaveURL(/experience=women/);
});

test("Shop all expands the curated price range to the full catalog", async ({
  page,
}) => {
  await page.goto("/shop?experience=men", { waitUntil: "domcontentloaded" });
  await expect(page.getByText("6 items", { exact: true })).toBeVisible();
  await page
    .getByRole("navigation", { name: "Shop experiences" })
    .getByRole("link", { name: "Shop all", exact: true })
    .click();
  await expect(page).toHaveURL(/\/shop$/);
  await expect(page.getByText("9 items", { exact: true })).toBeVisible();
  const search = page.getByRole("searchbox", { name: "Search products" });
  await search.fill("Blue Lace Agate");
  await expect(
    page.locator('a[href^="/products/blue-lace-agate-silver-pendant"]').first(),
  ).toBeVisible();
  await search.fill("Pearl");
  await expect(
    page.locator('a[href^="/products/pearl-silver-necklace-v"]').first(),
  ).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/shop\?experience=men$/);
  await expect(page.getByText("6 items", { exact: true })).toBeVisible();
  await page.goForward();
  await expect(page.getByText("9 items", { exact: true })).toBeVisible();

  await page.goto("/shop?experience=women", {
    waitUntil: "domcontentloaded",
  });
  await expect(page.getByText("6 items", { exact: true })).toBeVisible();
  await page
    .getByRole("navigation", { name: "Shop experiences" })
    .getByRole("link", { name: "Shop all", exact: true })
    .click();
  await expect(page.getByText("9 items", { exact: true })).toBeVisible();
});

test("journal browsing and search retain the selected experience", async ({
  page,
}) => {
  await page.goto("/journal?experience=women", {
    waitUntil: "domcontentloaded",
  });
  await expect(page.locator('[data-experience="women"]')).toHaveCount(1);
  const search = page.getByRole("searchbox", { name: "Search the Journal" });
  await search.fill("moonstone");
  await search.press("Enter");
  await expect(page).toHaveURL(/q=moonstone&experience=women/);
  await page
    .getByRole("link", { name: "Moonstone and the folklore of the moon" })
    .click();
  await expect(page).toHaveURL(
    /\/journal\/moonstone-and-the-folklore-of-the-moon\?experience=women$/,
  );
  await expect(
    page.getByRole("link", { name: "Necklaces", exact: true }).last(),
  ).toHaveAttribute("href", "/necklaces?experience=women");
  await page.getByRole("link", { name: "Back to Journal" }).click();
  await expect(page).toHaveURL(/\/journal\?experience=women$/);
  await page.getByRole("link", { name: "Stones", exact: true }).click();
  await expect(page).toHaveURL(/category=stones&experience=women/);
});
