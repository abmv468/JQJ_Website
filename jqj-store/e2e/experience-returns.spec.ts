import { expect, test } from "@playwright/test";
import {
  addProductToCart,
  fillCheckout,
  installCheckoutIsolation,
  seedReusedAirwallexAttempt,
  stubAirwallexAlreadyPaidReuse,
  stubAirwallexVerify,
  submitAndAssertParity,
  waitForCheckoutResponse,
} from "./helpers/checkout-parity";

test.beforeEach(async ({ page, baseURL }) => {
  await installCheckoutIsolation(page, baseURL);
});

for (const experience of ["women", "men", null, "invalid"] as const) {
  test(`signed-out account redirects preserve the ${experience ?? "neutral"} experience`, async ({
    page,
  }) => {
    const query = experience ? `?experience=${experience}` : "";
    await page.goto(`/account${query}`);
    await expect(page).toHaveURL(/\/auth\/login/);
    const expected =
      experience === "women" || experience === "men"
        ? `/account?experience=${experience}`
        : "/account";
    expect(new URL(page.url()).searchParams.get("next")).toBe(expected);
  });
}

for (const experience of ["women", "men"] as const) {
  test(`card checkout returns to confirmation in the ${experience} experience`, async ({
    page,
  }, testInfo) => {
    await addProductToCart(page, "amethyst-bracelet-xv");
    await page.goto(`/checkout?experience=${experience}`);
    await expect(page.locator(`[data-experience="${experience}"]`)).toHaveCount(
      1,
    );
    await fillCheckout(page);
    await submitAndAssertParity(
      page,
      testInfo,
      "airwallex",
      "order-experience",
    );
    await expect(
      page.getByRole("heading", { name: "Thank you for your order" }),
    ).toBeVisible();
    expect(new URL(page.url()).searchParams.get("experience")).toBe(experience);
    await expect(
      page.getByRole("link", { name: "Continue Shopping" }),
    ).toHaveAttribute("href", `/new?experience=${experience}`);
    await expect(
      page.getByRole("link", { name: "View Orders" }),
    ).toHaveAttribute("href", `/account?experience=${experience}`);

    const returns = await page.evaluate(() => {
      const value = sessionStorage.getItem("aw-return-urls");
      if (!value) throw new Error("Missing SDK return URLs");
      return JSON.parse(value) as { successUrl: string; failUrl: string };
    });
    for (const [url, state] of [
      [returns.successUrl, null],
      [returns.failUrl, "failed"],
    ]) {
      const destination = new URL(url!);
      expect(destination.origin).toBe(new URL(page.url()).origin);
      expect(destination.pathname).toBe("/order-confirmation");
      expect(destination.searchParams.get("provider")).toBe("airwallex");
      expect(destination.searchParams.get("order_id")).toBe("order-experience");
      expect(destination.searchParams.get("intent_id")).toBe("int_e2e");
      expect(destination.searchParams.get("state")).toBe(state);
      expect(destination.searchParams.get("experience")).toBe(experience);
    }
  });
}

test("cash on delivery keeps the selected experience on confirmation", async ({
  page,
}, testInfo) => {
  await addProductToCart(page, "amethyst-bracelet-xv");
  await page.goto("/checkout?experience=men");
  await expect(page.locator('[data-experience="men"]')).toHaveCount(1);
  await fillCheckout(page);
  await submitAndAssertParity(page, testInfo, "cod", "order-cod-experience");
  await expect(
    page.getByRole("heading", { name: "Thank you for your order" }),
  ).toBeVisible();
  const destination = new URL(page.url());
  expect(destination.searchParams.get("order_id")).toBe("order-cod-experience");
  expect(destination.searchParams.get("method")).toBe("cod");
  expect(destination.searchParams.get("experience")).toBe("men");
});

test("an already-paid card order keeps the selected experience", async ({
  page,
}) => {
  const reuse = {
    orderId: "order-paid-experience",
    intentId: "int_paid_experience",
    idempotencyKey: "11111111-1111-4111-8111-111111111111",
  };
  await addProductToCart(page, "amethyst-bracelet-xv");
  await page.goto("/checkout?experience=women");
  await expect(page.locator('[data-experience="women"]')).toHaveCount(1);
  await fillCheckout(page);
  await seedReusedAirwallexAttempt(page, {
    orderId: reuse.orderId,
    paymentIntentId: reuse.intentId,
    idempotencyKey: reuse.idempotencyKey,
  });
  const captured = await stubAirwallexAlreadyPaidReuse(page, reuse);
  await stubAirwallexVerify(page, reuse.orderId);
  const response = waitForCheckoutResponse(page, "airwallex");
  await page
    .getByRole("button", { name: "Continue to Secure Payment" })
    .click();
  expect((await response).ok()).toBe(true);
  await expect(
    page.getByRole("heading", { name: "Thank you for your order" }),
  ).toBeVisible();
  expect(captured.alreadyPaid).toBe(true);
  const destination = new URL(page.url());
  expect(destination.searchParams.get("order_id")).toBe(reuse.orderId);
  expect(destination.searchParams.get("intent_id")).toBe(reuse.intentId);
  expect(destination.searchParams.get("experience")).toBe("women");
  expect(
    await page.evaluate(() =>
      JSON.parse(sessionStorage.getItem("aw-calls") ?? "[]"),
    ),
  ).toEqual([]);
});

test("legacy card confirmation retains the experience and session parameter", async ({
  page,
}) => {
  await page.route(/\/api\/checkout\/verify$/, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ orderId: "order-legacy" }),
    }),
  );
  const verification = page.waitForRequest(/\/api\/checkout\/verify$/);
  await page.goto(
    "/order-confirmation?session_id=session-legacy&experience=men",
  );
  expect((await verification).postDataJSON()).toEqual({
    sessionId: "session-legacy",
  });
  await expect(
    page.getByRole("heading", { name: "Thank you for your order" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Continue Shopping" }),
  ).toHaveAttribute("href", "/new?experience=men");
  await expect(page.getByRole("link", { name: "View Orders" })).toHaveAttribute(
    "href",
    "/account?experience=men",
  );
});

test("failed payment offers an experience-aware checkout retry", async ({
  page,
}) => {
  await page.route(/\/api\/checkout\/airwallex\/verify$/, (route) =>
    route.fulfill({
      status: 402,
      contentType: "application/json",
      body: JSON.stringify({
        orderId: "order-experience",
        paymentStatus: "failed",
        succeeded: false,
        failed: true,
        pending: false,
      }),
    }),
  );
  await page.goto(
    "/order-confirmation?provider=airwallex&order_id=order-experience&state=failed&experience=men",
  );
  await expect(page.locator('[data-experience="men"]')).toHaveCount(1);
  await expect(
    page.getByRole("link", { name: "Return to Checkout" }),
  ).toHaveAttribute("href", "/checkout?experience=men");
});

test("pending, cancelled, and error returns preserve the retry experience", async ({
  page,
}) => {
  for (const result of [
    { status: 202, paymentStatus: "pending", pending: true },
    { status: 402, paymentStatus: "cancelled", failed: true },
    { status: 500, paymentStatus: "error", error: "Verification failed" },
  ]) {
    await page.route(/\/api\/checkout\/airwallex\/verify$/, (route) =>
      route.fulfill({
        status: result.status,
        contentType: "application/json",
        body: JSON.stringify({ orderId: "order-experience", ...result }),
      }),
    );
    await page.goto(
      "/order-confirmation?provider=airwallex&order_id=order-experience&experience=women",
    );
    await expect(page.locator('[data-experience="women"]')).toHaveCount(1);
    await expect(
      page.getByRole("link", { name: "Return to Checkout" }),
    ).toHaveAttribute("href", "/checkout?experience=women");
  }
});
