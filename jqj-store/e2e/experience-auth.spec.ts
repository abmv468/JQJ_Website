import { createServer } from "node:http";
import { expect, test, type Page } from "@playwright/test";
import { authUser, stubBrowserAuth } from "./helpers/auth-isolation";
import { installCheckoutIsolation } from "./helpers/checkout-parity";

const email = "shopper@example.com";
const password = "Test-password-123";

async function submitSignIn(page: Page) {
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

function nextFromHref(href: string | null) {
  if (!href) throw new Error("Missing auth link");
  return new URL(href, "http://127.0.0.1:3000").searchParams.get("next");
}

test.beforeEach(async ({ page, baseURL }) => {
  await installCheckoutIsolation(page, baseURL);
});

for (const experience of ["women", "men", null] as const) {
  test(`sign-in preserves the ${experience ?? "neutral"} shopping destination`, async ({
    page,
    baseURL,
  }) => {
    await stubBrowserAuth(page, new URL(baseURL!).origin);
    const params = new URLSearchParams({
      next: "/new?stone=Agate#catalog-search",
    });
    if (experience) params.set("experience", experience);
    await page.goto(`/auth/login?${params}`);
    await submitSignIn(page);
    await expect(page).toHaveURL(/\/new\?/);
    const destination = new URL(page.url());
    expect(destination.searchParams.get("stone")).toBe("Agate");
    expect(destination.searchParams.get("experience")).toBe(experience);
    expect(destination.hash).toBe("#catalog-search");
  });
}

test("sign-in rejects an external next destination while preserving the experience", async ({
  page,
  baseURL,
}) => {
  await stubBrowserAuth(page, new URL(baseURL!).origin);
  const params = new URLSearchParams({
    next: "//example.com/not-local",
    experience: "men",
  });
  const externalRequests: string[] = [];
  page.on("request", (request) => {
    if (request.url().startsWith("https://example.com/")) {
      externalRequests.push(request.url());
    }
  });
  await page.goto(`/auth/login?${params}`);
  await submitSignIn(page);
  await expect
    .poll(() => new URL(page.url()).searchParams.get("next"))
    .toBe("/account?experience=men");
  expect(new URL(page.url()).origin).toBe(new URL(baseURL!).origin);
  expect(externalRequests).toEqual([]);
});

test("signup and confirmation resend keep the intended experience", async ({
  page,
  baseURL,
}) => {
  const calls = await stubBrowserAuth(page, new URL(baseURL!).origin);
  const params = new URLSearchParams({
    next: "/checkout?step=contact",
    experience: "women",
  });
  await page.goto(`/auth/login?${params}`);
  await page.getByRole("tab", { name: "Create Account" }).click();
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password", { exact: true }).fill(password);
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Check your inbox" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Resend confirmation email" }).click();
  await expect(page.getByRole("status")).toHaveText(
    "Another email is on its way.",
  );

  for (const path of ["/auth/v1/signup", "/auth/v1/resend"]) {
    const call = calls.find((entry) => entry.path === path);
    if (!call?.redirectTo) throw new Error(`Missing callback for ${path}`);
    const callback = new URL(call.redirectTo);
    expect(callback.pathname).toBe("/auth/confirm");
    expect(callback.searchParams.get("next")).toBe(
      "/checkout?step=contact&experience=women",
    );
  }
  expect(
    nextFromHref(
      await page
        .getByRole("link", { name: "Back to sign in" })
        .getAttribute("href"),
    ),
  ).toBe("/checkout?step=contact&experience=women");
});

test("email confirmation continues or returns to sign-in with the intended destination", async ({
  page,
}) => {
  const next = "/checkout?experience=women";
  const params = new URLSearchParams({ status: "success", next });
  await page.goto(`/auth/verify?${params}`);
  await expect(page.getByRole("link", { name: "Continue" })).toHaveAttribute(
    "href",
    next,
  );

  params.set("status", "error");
  await page.goto(`/auth/verify?${params}`);
  expect(
    nextFromHref(
      await page
        .getByRole("link", { name: "Back to sign in" })
        .getAttribute("href"),
    ),
  ).toBe(next);
});

test("an invalid confirmation link retains its destination through the callback", async ({
  page,
}) => {
  const next = "/checkout?experience=women";
  await page.goto(`/auth/confirm?${new URLSearchParams({ next })}`);
  await expect(page).toHaveURL(/\/auth\/verify\?/);
  expect(new URL(page.url()).searchParams.get("status")).toBe("invalid");
  expect(
    nextFromHref(
      await page
        .getByRole("link", { name: "Back to sign in" })
        .getAttribute("href"),
    ),
  ).toBe(next);
});

test("password recovery and resend retain the intended shopping destination", async ({
  page,
  baseURL,
}) => {
  const calls = await stubBrowserAuth(page, new URL(baseURL!).origin);
  const params = new URLSearchParams({ next: "/checkout", experience: "men" });
  await page.goto(`/auth/login?${params}`);
  const forgotLink = page.getByRole("link", { name: "Forgot password?" });
  await expect
    .poll(async () => nextFromHref(await forgotLink.getAttribute("href")))
    .toBe("/checkout?experience=men");
  await forgotLink.click();
  await expect(page).toHaveURL(/\/auth\/forgot-password\?/);
  await expect(
    page.getByRole("heading", { name: "Forgot password" }),
  ).toBeVisible();
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(
    page.getByRole("heading", { name: "Check your inbox" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Resend reset link" }).click();
  await expect(page.getByRole("status")).toHaveText(
    "Another email is on its way.",
  );
  const recoveryCalls = calls.filter(
    (entry) => entry.path === "/auth/v1/recover",
  );
  expect(recoveryCalls).toHaveLength(2);
  for (const call of recoveryCalls) {
    if (!call.redirectTo) throw new Error("Missing recovery callback");
    const callback = new URL(call.redirectTo);
    expect(callback.pathname).toBe("/auth/reset-password");
    expect(callback.searchParams.get("next")).toBe("/checkout?experience=men");
  }
  expect(
    nextFromHref(
      await page
        .getByRole("link", { name: "Back to sign in" })
        .getAttribute("href"),
    ),
  ).toBe("/checkout?experience=men");

  const invalid = new URLSearchParams({
    error: "expired",
    next: "/checkout?experience=men",
  });
  await page.goto(`/auth/reset-password?${invalid}`);
  await expect(
    page.getByRole("heading", { name: "We couldn’t use this link" }),
  ).toBeVisible();
  expect(
    nextFromHref(
      await page
        .getByRole("link", { name: "Request a new reset link" })
        .getAttribute("href"),
    ),
  ).toBe("/checkout?experience=men");
});

test("a completed password reset returns to sign-in with the experience", async ({
  page,
  baseURL,
}) => {
  await stubBrowserAuth(page, new URL(baseURL!).origin);
  const reset = `/auth/reset-password?${new URLSearchParams({
    next: "/checkout?experience=women",
  })}`;
  await page.goto(`/auth/login?${new URLSearchParams({ next: reset })}`);
  await submitSignIn(page);
  await expect(page).toHaveURL(/\/auth\/reset-password\?/);
  await page.getByLabel("New password").fill("Another-test-password-123");
  await page.getByLabel("Confirm password").fill("Another-test-password-123");
  await page.getByRole("button", { name: "Reset password" }).click();
  await expect(page).toHaveURL(/\/auth\/login\?status=password-updated/);
  expect(new URL(page.url()).searchParams.get("next")).toBe(
    "/checkout?experience=women",
  );
});

test("authenticated account, reorder, and expired-session redirects retain the experience", async ({
  page,
  baseURL,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "chromium",
    "The local server-auth stub is exercised once on desktop.",
  );
  const signature = "account-guard-test";
  const server = createServer((request, response) => {
    response.setHeader("content-type", "application/json");
    if (
      request.url === "/auth/v1/user" &&
      request.headers.authorization?.endsWith(`.${signature}`)
    ) {
      response.writeHead(200).end(JSON.stringify(authUser));
    } else {
      response.writeHead(401).end(JSON.stringify({ message: "Invalid token" }));
    }
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(54399, "127.0.0.1", resolve);
  });

  try {
    const appOrigin = new URL(baseURL!).origin;
    await stubBrowserAuth(page, appOrigin, signature);
    const headers = {
      "access-control-allow-origin": appOrigin,
      "access-control-allow-credentials": "true",
      "access-control-allow-methods": "GET, OPTIONS",
      "access-control-allow-headers": "*",
    };
    const rows: Record<string, unknown> = {
      customer_profiles: null,
      customer_addresses: [],
      products: [
        {
          id: "product-test",
          slug: "amethyst-bracelet-xv",
          name: "Amethyst Bracelet XV",
          price: 330.99,
          images: ["/products/lifestyle.webp"],
        },
      ],
      orders: [
        {
          id: "order-test",
          status: "paid",
          payment_status: "succeeded",
          payment_provider: "airwallex",
          fulfillment_status: "processing",
          currency: "USD",
          total_amount: 330.99,
          refunded_amount: 0,
          shipping_amount: 0,
          customer_name: "Test shopper",
          customer_email: authUser.email,
          shipping_address: {},
          created_at: "2026-01-01T00:00:00Z",
          order_items: [
            {
              id: "line-test",
              product_id: "product-test",
              product_name: "Amethyst Bracelet XV",
              quantity: 1,
              price_at_purchase: 330.99,
              line_item_meta: { product_slug: "amethyst-bracelet-xv" },
            },
          ],
        },
      ],
    };
    await page.route(/^http:\/\/127\.0\.0\.1:54399\/rest\/v1\/.*/, (route) => {
      if (route.request().method() === "OPTIONS") {
        return route.fulfill({ status: 204, headers });
      }
      const table = new URL(route.request().url()).pathname.split("/").pop();
      if (!table || !(table in rows)) {
        return route.fulfill({
          status: 501,
          headers,
          json: { error: `Unexpected table: ${table}` },
        });
      }
      return route.fulfill({ status: 200, headers, json: rows[table] });
    });

    await page.goto("/auth/login?experience=women");
    await submitSignIn(page);
    await expect(page).toHaveURL(/\/account\?experience=women/);
    await expect(
      page.getByRole("heading", { name: "My Account" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Reorder" }).click();
    await expect(page).toHaveURL(/\/cart\?experience=women/);
    await expect(
      page.getByRole("link", { name: "Amethyst Bracelet XV", exact: true }),
    ).toBeVisible();

    await page.route(
      /^http:\/\/127\.0\.0\.1:54399\/auth\/v1\/user(?:\?.*)?$/,
      (route) =>
        route.fulfill({
          status: 401,
          headers,
          json: { code: "bad_jwt", message: "Session expired" },
        }),
    );
    await page.goto("/account?experience=women");
    await expect(page).toHaveURL(/\/auth\/login\?experience=women/);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
