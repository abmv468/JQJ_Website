import { expect, test, type Page } from "@playwright/test";

async function openStore(
  page: Page,
  path: string,
  baseURL: string | undefined,
) {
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

  const response = await page.goto(path);
  expect(response?.status()).toBeLessThan(400);
  await page.evaluate(() => document.fonts.ready);
}

test("announcement bar is one still shipping sentence", async ({
  page,
  baseURL,
}) => {
  await openStore(page, "/", baseURL);
  const bar = page.getByRole("region", { name: "Announcements" });
  await expect(bar).toBeVisible();
  await expect(bar).toHaveText(
    "Free worldwide shipping on orders over $250.00.",
  );
  await expect(bar).not.toContainText("Premium natural gemstones");
  await expect(bar).not.toContainText("Free resizing");
  await expect(bar.locator("a, button")).toHaveCount(0);

  const reading = await bar.evaluate((element) => {
    const style = getComputedStyle(element);
    const copy = element.querySelector("p");
    const copyStyle = copy ? getComputedStyle(copy) : null;
    const header = document.querySelector("header");
    return {
      position: style.position,
      headerPosition: header ? getComputedStyle(header).position : "",
      textAlign: copyStyle?.textAlign ?? "",
      transform: copyStyle?.textTransform ?? "",
      color: copyStyle?.color ?? "",
      background: style.backgroundColor,
      animation: style.animationName,
    };
  });

  expect(reading.position).not.toBe("sticky");
  expect(reading.position).not.toBe("fixed");
  expect(reading.headerPosition).toBe("sticky");
  expect(reading.textAlign).toBe("center");
  expect(reading.transform).toBe("none");
  expect(reading.color).toBe("rgb(255, 255, 255)");
  expect(reading.background).toBe("rgb(28, 28, 28)");
  expect(reading.animation).toBe("none");

  await page.evaluate(() => window.scrollTo(0, 900));
  await expect
    .poll(async () =>
      page.evaluate(() => {
        const announcement = document.querySelector(".announcement-bar");
        const header = document.querySelector("header");
        return {
          barTop: announcement?.getBoundingClientRect().top ?? 0,
          headerTop: header?.getBoundingClientRect().top ?? 99,
          scrollY: window.scrollY,
        };
      }),
    )
    .toMatchObject({ headerTop: expect.any(Number) });

  const scrolled = await page.evaluate(() => {
    const announcement = document.querySelector(".announcement-bar");
    const header = document.querySelector("header");
    return {
      barTop: announcement?.getBoundingClientRect().top ?? 0,
      headerTop: header?.getBoundingClientRect().top ?? 99,
      scrollY: window.scrollY,
    };
  });
  expect(scrolled.scrollY).toBeGreaterThan(100);
  expect(scrolled.barTop).toBeLessThan(0);
  expect(scrolled.headerTop).toBeLessThanOrEqual(1);
});

test("announcement bar persists on an inner storefront page", async ({
  page,
  baseURL,
}) => {
  await openStore(page, "/journal", baseURL);
  await expect(page.getByRole("region", { name: "Announcements" })).toHaveText(
    "Free worldwide shipping on orders over $250.00.",
  );
});
