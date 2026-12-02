import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/*", async (route) => {
    if (route.request().resourceType() === "image") return route.abort();
    return route.continue();
  });
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("answers and policy guidance remain readable", async ({ page }) => {
    await page.goto("/faqs", { waitUntil: "domcontentloaded" });
    await expect(page.locator("details")).toHaveCount(12);
    await expect(
      page.getByRole("searchbox", { name: "Search FAQs" }),
    ).toBeDisabled();
    await page
      .locator("summary")
      .filter({ hasText: "Are all items returnable?" })
      .click();
    await expect(
      page.getByText(
        "Final sale, custom, and personalized pieces are excluded.",
        { exact: true },
      ),
    ).toBeVisible();
    await page.goto("/measure", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: "Three steps to your fit" }),
    ).toBeVisible();
    await expect(page.locator(".wrist-guide figure")).toHaveCount(3);
    await expect(
      page.getByRole("button", { name: "Calculate fit" }),
    ).toBeDisabled();
    await expect(
      page.getByRole("heading", { name: "Measure Your Wrist", exact: true }),
    ).toBeVisible();
  });
});

test("help navigation and sizing work in the women's experience", async ({
  page,
}) => {
  await page.goto("/help?experience=women", { waitUntil: "domcontentloaded" });
  await expect(page.locator('[data-experience="women"]')).toHaveCount(1);
  await expect(page.locator(".support-surface")).toHaveCSS(
    "background-color",
    "rgb(243, 245, 243)",
  );
  await page
    .locator(".support-tiles")
    .getByRole("link", { name: /Size Guide/ })
    .click();
  await expect(page).toHaveURL(/\/measure\?experience=women$/);
  await expect(page.locator(".wrist-guide figure")).toHaveCount(3);
  const navigation = page.getByRole("navigation", {
    name: "Help and policies",
  });
  await expect(
    navigation.getByRole("link", { name: "Size Guide", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await page.getByRole("button", { name: "Calculate fit" }).click();
  await expect(
    page.getByText("Enter a wrist measurement greater than zero."),
  ).toBeVisible();
  await page.getByLabel("Wrist measurement", { exact: true }).fill("16");
  await page.getByRole("button", { name: "Calculate fit" }).click();
  await expect(page.locator("output")).toContainText("17.25 cm");
  await page
    .getByRole("combobox", { name: "Preferred fit", exact: true })
    .selectOption("relaxed");
  await expect(page.locator("output")).toContainText("18.50 cm");
  await page
    .getByRole("combobox", { name: "Unit", exact: true })
    .selectOption("in");
  await page.getByLabel("Wrist measurement", { exact: true }).fill("6.5");
  await expect(page.locator("output")).toContainText("7.50 in");
  const width = await page.evaluate(() => ({
    content: document.documentElement.scrollWidth,
    viewport: innerWidth,
  }));
  expect(width.content).toBeLessThanOrEqual(width.viewport);
});

test("measurement illustrations remain readable across themes and screen sizes", async ({
  page,
}) => {
  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const experience of ["women", "men"]) {
      await page.goto(`/measure?experience=${experience}`, {
        waitUntil: "domcontentloaded",
      });
      await expect(
        page.locator(`[data-experience="${experience}"]`),
      ).toHaveCount(1);
      const guide = page.locator(".wrist-guide");
      await expect(guide.locator("svg")).toHaveCount(3);
      for (const step of ["Wrap", "Mark", "Measure"]) {
        await expect(guide.getByRole("heading", { name: step })).toBeVisible();
      }
      for (const image of await guide.locator("svg").all()) {
        await expect(image).toBeVisible();
        const bounds = await image.boundingBox();
        expect(bounds?.width).toBeGreaterThan(180);
      }
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true);
    }
  }
});

test("FAQs support search, empty results, and keyboard disclosure", async ({
  page,
}) => {
  await page.goto("/faqs", { waitUntil: "domcontentloaded" });
  const search = page.getByRole("searchbox", { name: "Search FAQs" });
  await search.fill("returnable");
  await expect(page.getByRole("status")).toContainText("1 answer found");
  const summary = page
    .locator("summary")
    .filter({ hasText: "Are all items returnable?" });
  await summary.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByText(
      "Final sale, custom, and personalized pieces are excluded.",
      { exact: true },
    ),
  ).toBeVisible();
  await search.fill("zzzzunmatched");
  await expect(
    page.getByRole("heading", { name: "No matching answers" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Show all FAQs" }).click();
  await expect(page.getByRole("status")).toContainText("12 answers found");
  await page
    .getByRole("button", { name: "Shipping & Delivery", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("3 answers found");
});

test("every requested page is reachable and policy anchors work", async ({
  page,
}) => {
  for (const [route, heading] of [
    ["/help", "Need Help?"],
    ["/policies", "Our policies"],
    ["/gift-packaging", "Gift Packaging"],
    ["/track-order", "Track my Order"],
    ["/privacy", "Privacy Policy"],
    ["/shipping", "Shipping Policy"],
    ["/refund-policy", "Refund Policy"],
    ["/terms", "Terms & Conditions"],
    ["/returns", "Returns, Resizes & Exchanges"],
    ["/repair", "Warranty & Repairs"],
  ]) {
    const response = await page.goto(route, { waitUntil: "domcontentloaded" });
    expect(response?.status()).toBe(200);
    await expect(
      page.getByRole("heading", { level: 1, name: heading, exact: true }),
    ).toBeVisible();
    const width = await page.evaluate(() => ({
      content: document.documentElement.scrollWidth,
      viewport: innerWidth,
    }));
    expect(width.content).toBeLessThanOrEqual(width.viewport);
  }
  await page.goto("/refund-policy?experience=men", {
    waitUntil: "domcontentloaded",
  });
  await page
    .getByRole("navigation", { name: "On this page" })
    .getByRole("link", { name: "Refund Timing" })
    .click();
  await expect(page).toHaveURL(/#refund-timing$/);
  await expect(page.locator("#refund-timing")).toContainText(
    "5–10 business days",
  );
  await page.goto("/track-order?experience=women", {
    waitUntil: "domcontentloaded",
  });
  await expect(
    page.getByRole("link", { name: "View my orders", exact: true }),
  ).toHaveAttribute("href", "/account?experience=women");
  await expect(
    page.getByRole("link", { name: "Email shipping support", exact: true }),
  ).toHaveAttribute("href", /^mailto:shipping@jqdgroup.com/);
});
