import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

async function openHome(page: Page, baseURL: string | undefined) {
  const appOrigin = new URL(baseURL ?? "http://127.0.0.1:3000").origin;
  await page.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith("data:") || url.startsWith("blob:")) {
      return route.continue();
    }
    try {
      if (new URL(url).origin === appOrigin) return route.continue();
    } catch {
      // Abort unparseable targets along with anything off-origin.
    }
    return route.abort("blockedbyclient");
  });

  const response = await page.goto("/");
  expect(response?.status()).toBeLessThan(400);
}

test("mobile drawer opens, shows a submenu, and closes", async ({
  page,
  baseURL,
}) => {
  await openHome(page, baseURL);

  await expect(page.getByRole("dialog", { name: "Menu" })).toHaveCount(0);
  await page.getByRole("button", { name: "Open menu" }).click();

  const dialog = page.getByRole("dialog", { name: "Menu" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("link", { name: "New" })).toBeVisible();
  await expect(
    dialog.getByRole("link", { name: "Limited edition" }),
  ).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Bracelets" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Necklaces" })).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Journal" })).toBeVisible();
  await expect(dialog).not.toContainText("Navigation");
  await expect(dialog).not.toContainText(
    "Explore new releases and collector favorites.",
  );
  await expect(dialog).not.toContainText("Materials");
  await expect(dialog).not.toContainText("Wishlist");
  await expect(
    dialog.getByRole("combobox", { name: "Currency" }),
  ).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Login" })).toBeVisible();
  await expect(dialog.locator("img")).toHaveCount(0);
  await expect(dialog.locator('[aria-label="Cart"]')).toHaveCount(0);
  await expect(dialog.locator('[aria-label="Open search"]')).toHaveCount(0);
  await expect(page.locator('header [aria-label="Cart"]')).toHaveCount(1);

  await dialog.getByRole("button", { name: "Bracelets" }).click();
  await expect(dialog.getByRole("link", { name: "New" })).toHaveCount(0);
  await expect(
    dialog.getByRole("link", { name: "All Bracelets" }),
  ).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Cool Blues" })).toBeVisible();
  await expect(dialog.locator("img")).toHaveCount(0);

  await dialog.getByRole("button", { name: "Bracelets" }).click();
  await expect(dialog.getByRole("link", { name: "New" })).toBeVisible();

  await dialog.getByRole("button", { name: "Close menu" }).click();
  await expect(page.getByRole("dialog", { name: "Menu" })).toHaveCount(0);

  await page.getByRole("button", { name: "Open menu" }).click();
  await expect(page.getByRole("dialog", { name: "Menu" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Menu" })).toHaveCount(0);

  await page.getByRole("button", { name: "Open menu" }).click();
  await expect(page.getByRole("dialog", { name: "Menu" })).toBeVisible();
  await page
    .locator(".store-nav-overlay")
    .click({ position: { x: 380, y: 160 } });
  await expect(page.getByRole("dialog", { name: "Menu" })).toHaveCount(0);
});

test("keyboard focus stays inside the open drawer", async ({
  page,
  baseURL,
}) => {
  await openHome(page, baseURL);
  await page.getByRole("button", { name: "Open menu" }).click();

  const dialog = page.getByRole("dialog", { name: "Menu" });
  const close = dialog.getByRole("button", { name: "Close menu" });
  await expect(close).toBeFocused();

  await page.keyboard.press("Shift+Tab");
  await expect(dialog.getByRole("link", { name: "Login" })).toBeFocused();

  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();

  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("link", { name: "New" })).toBeFocused();
  await expect(page.locator(".store-nav-overlay")).not.toBeFocused();
});

test("widening to desktop closes the drawer and releases Tab", async ({
  page,
  baseURL,
}) => {
  await openHome(page, baseURL);
  await page.getByRole("button", { name: "Open menu" }).click();
  await expect(page.getByRole("dialog", { name: "Menu" })).toBeVisible();

  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.getByRole("dialog", { name: "Menu" })).toHaveCount(0);
  await expect
    .poll(() => page.evaluate(() => document.body.style.overflow))
    .not.toBe("hidden");

  await page.keyboard.press("Tab");
  const trapped = await page.evaluate(() => {
    const dialog = document.querySelector('[role="dialog"]');
    return Boolean(dialog?.contains(document.activeElement));
  });
  expect(trapped).toBe(false);
  await expect(page.getByRole("link", { name: "New" })).toBeVisible();
});
