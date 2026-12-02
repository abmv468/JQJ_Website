import type { Page } from "@playwright/test";

type AuthCall = {
  path: string;
  method: string;
  redirectTo: string | null;
};

export const authUser = {
  id: "00000000-0000-4000-8000-000000000001",
  aud: "authenticated",
  role: "authenticated",
  email: "shopper@example.com",
  app_metadata: { provider: "email", providers: ["email"] },
  user_metadata: {},
  created_at: "2026-01-01T00:00:00Z",
};

export async function stubBrowserAuth(
  page: Page,
  appOrigin: string,
  tokenSignature = "test-signature",
) {
  const calls: AuthCall[] = [];
  const headers = {
    "access-control-allow-origin": appOrigin,
    "access-control-allow-credentials": "true",
    "access-control-allow-methods": "GET, POST, PUT, OPTIONS",
    "access-control-allow-headers": "*",
  };

  await page.route(/^http:\/\/127\.0\.0\.1:54399\/auth\/v1\/.*/, (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === "OPTIONS") {
      return route.fulfill({ status: 204, headers });
    }

    calls.push({
      path: url.pathname,
      method: request.method(),
      redirectTo: url.searchParams.get("redirect_to"),
    });

    let body: object;
    if (url.pathname === "/auth/v1/token" && request.method() === "POST") {
      const expiresAt = Math.floor(Date.now() / 1000) + 3600;
      const header = Buffer.from(
        JSON.stringify({ alg: "HS256", typ: "JWT" }),
      ).toString("base64url");
      const payload = Buffer.from(
        JSON.stringify({ sub: authUser.id, exp: expiresAt }),
      ).toString("base64url");
      body = {
        access_token: `${header}.${payload}.${tokenSignature}`,
        refresh_token: "test-refresh-token",
        token_type: "bearer",
        expires_in: 3600,
        expires_at: expiresAt,
        user: authUser,
      };
    } else if (
      url.pathname === "/auth/v1/signup" ||
      url.pathname === "/auth/v1/user"
    ) {
      body = authUser;
    } else if (
      url.pathname === "/auth/v1/resend" ||
      url.pathname === "/auth/v1/recover" ||
      url.pathname === "/auth/v1/logout"
    ) {
      body = {};
    } else {
      return route.fulfill({
        status: 501,
        headers,
        json: {
          error: `Unexpected auth request: ${request.method()} ${url.pathname}`,
        },
      });
    }

    return route.fulfill({ status: 200, headers, json: body });
  });

  return calls;
}
