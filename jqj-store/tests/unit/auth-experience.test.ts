import { describe, expect, it } from "vitest";
import {
  authNextPath,
  authPathWithNext,
  authRedirectUrl,
} from "@/lib/auth/redirect-url";

describe("experience-aware authentication redirects", () => {
  it("carries a valid experience while retaining destination filters and fragments", () => {
    const params = new URLSearchParams({
      next: "/new?stone=Agate#catalog-search",
      experience: "women",
    });
    expect(authNextPath(params)).toBe(
      "/new?stone=Agate&experience=women#catalog-search",
    );
    params.set("experience", "men");
    params.set("next", "/checkout?experience=women");
    expect(authNextPath(params)).toBe("/checkout?experience=men");
    params.delete("experience");
    expect(authNextPath(params)).toBe("/checkout?experience=women");
  });

  it("rejects unsafe destinations and invalid experience values", () => {
    for (const next of [
      "https://example.com",
      "//example.com",
      "/\\example.com",
      "account",
    ]) {
      expect(
        authNextPath(new URLSearchParams({ next, experience: "men" })),
      ).toBe("/account?experience=men");
    }
    expect(
      authNextPath(
        new URLSearchParams({ next: "/checkout", experience: "invalid" }),
      ),
    ).toBe("/checkout");
    expect(authNextPath(new URLSearchParams())).toBe("/account");
    expect(authPathWithNext("/auth/login", "//example.com")).toBe(
      "/auth/login",
    );
  });

  it("round-trips the destination through auth links and email callbacks", () => {
    const next = "/checkout?step=contact&experience=women";
    const login = new URL(
      authPathWithNext("/auth/login?status=password-updated", next),
      "http://localhost",
    );
    expect(login.searchParams.get("status")).toBe("password-updated");
    expect(login.searchParams.get("next")).toBe(next);
    const callback = new URL(
      authRedirectUrl("/auth/confirm", "http://localhost", next),
    );
    expect(callback.pathname).toBe("/auth/confirm");
    expect(callback.searchParams.get("next")).toBe(next);
    expect(authPathWithNext("/auth/login", "/account")).toBe("/auth/login");
  });
});
