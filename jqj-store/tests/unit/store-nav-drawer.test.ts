import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { megaMenus, navLinks } from "@/components/layout/Header";
import StoreNavDrawer from "@/components/layout/StoreNavDrawer";
import { SUPPORTED_CURRENCIES, type SupportedCurrency } from "@/lib/currency";

vi.mock("@/components/ui/ExperienceLink", () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href?: string;
    children?: ReactNode;
    [key: string]: unknown;
  }) => createElement("a", { href, ...props }, children),
}));

const noop = () => undefined;

function renderDrawer(
  overrides: Partial<Parameters<typeof StoreNavDrawer>[0]> = {},
) {
  return renderToStaticMarkup(
    createElement(StoreNavDrawer, {
      open: true,
      links: navLinks,
      menus: megaMenus,
      section: null,
      signedIn: false,
      signOutError: null,
      currency: "USD" satisfies SupportedCurrency,
      supportedCurrencies: SUPPORTED_CURRENCIES,
      journalCurrent: false,
      onClose: noop,
      onOpenSection: noop,
      onBack: noop,
      onNavigate: noop,
      onCurrencyChange: noop,
      onSignOut: noop,
      ...overrides,
    }),
  );
}

function rowMarkup(html: string, label: string): string {
  const needle = `>${label}<`;
  const at = html.indexOf(needle);
  expect(at, label).toBeGreaterThan(-1);
  return html.slice(at, at + 500);
}

describe("store nav drawer", () => {
  it("renders nothing while closed", () => {
    expect(renderDrawer({ open: false })).toBe("");
  });

  it("opens a dark drawer with sentence-case destinations and no title", () => {
    const html = renderDrawer({ journalCurrent: true });

    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-label="Menu"');
    expect(html).toContain("bg-[#1c1c1c]");
    expect(html).toContain('aria-label="Close menu"');
    expect(html).toContain('tabindex="-1"');
    expect(html).not.toContain("Navigation");
    expect(html).not.toContain("Explore new releases and collector favorites.");
    expect(html).not.toContain("uppercase");
    expect(html).not.toContain("Sign In");
    expect(html).not.toContain("Materials");
    expect(html).not.toContain("Wishlist");
    expect(html).not.toContain("Sustainability");
    expect(html).not.toContain("Optima");

    for (const label of [
      "New",
      "Limited edition",
      "Bracelets",
      "Necklaces",
      "Journal",
    ]) {
      expect(html).toContain(`>${label}<`);
    }
    expect(html).not.toContain(">Limited Edition<");

    expect(rowMarkup(html, "New")).not.toContain("lucide-chevron-right");
    expect(rowMarkup(html, "Limited edition")).not.toContain(
      "lucide-chevron-right",
    );
    expect(rowMarkup(html, "Journal")).not.toContain("lucide-chevron-right");
    expect(rowMarkup(html, "Bracelets")).toContain("lucide-chevron-right");
    expect(rowMarkup(html, "Necklaces")).toContain("lucide-chevron-right");
    expect(html.match(/lucide-chevron-right/g)).toHaveLength(2);
    expect(html).not.toContain("lucide-chevron-left");

    expect(html).toContain('aria-current="page"');
    expect(html).toContain("mobile-nav-current");
    expect(html).toContain('href="/journal"');
    expect(html).toContain('href="/bracelets?tag=limited"');

    const listEnd = html.indexOf('id="mobile-currency"');
    const loginAt = html.indexOf(">Login<");
    expect(html.indexOf(">Journal<")).toBeLessThan(listEnd);
    expect(listEnd).toBeLessThan(loginAt);
    expect(html).toContain('href="/auth/login"');
    expect(html).not.toContain('href="/account"');
    expect(html).not.toContain(">Sign out<");
    for (const code of SUPPORTED_CURRENCIES) {
      expect(html).toContain(`value="${code}"`);
    }
    expect(html).not.toContain("Open search");
    expect(html).not.toContain('aria-label="Cart"');
    expect(html).not.toContain("<img");
  });

  it("moves account into the footer once a shopper is signed in", () => {
    const html = renderDrawer({
      signedIn: true,
      signOutError: "Could not sign out",
    });

    expect(html.indexOf(">Journal<")).toBeLessThan(
      html.indexOf('id="mobile-currency"'),
    );
    expect(html.indexOf('id="mobile-currency"')).toBeLessThan(
      html.indexOf(">Account<"),
    );
    expect(html).toContain('href="/account"');
    expect(html).not.toContain(">Login<");
    expect(html).not.toContain('href="/auth/login"');
    expect(html).toContain(">Sign out<");
    expect(html).toContain("Could not sign out");
  });

  it("replaces the root list with the existing bracelet sections", () => {
    const html = renderDrawer({ section: "bracelets" });

    expect(html).not.toContain(">New<");
    expect(html).not.toContain(">Limited edition<");
    expect(html).not.toContain(">Journal<");
    expect(html).toContain("lucide-chevron-left");
    expect(html).not.toContain("lucide-chevron-right");
    expect(html).toContain(">Bracelets<");
    expect(html).toContain(">All Bracelets<");
    expect(html).toContain(">Cool Blues<");
    expect(html).toContain(">Mini Beads<");
    expect(html).toContain('href="/bracelets"');
    expect(html).not.toContain("main-hover-card");
    expect(html).not.toContain("<img");
    expect(html).toContain('id="mobile-currency"');
    expect(html).toContain(">Login<");
  });

  it("uses the existing necklace sections and no campaign tiles", () => {
    const html = renderDrawer({ section: "necklaces" });

    expect(html).toContain(">All Necklaces<");
    expect(html).toContain(">Chain Necklaces<");
    expect(html).toContain(">Pendant Necklaces<");
    expect(html).toContain("Pearl Collective");
    expect(html).not.toContain(">New<");
    expect(html).not.toContain("main-hover-card");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("Materials");
    expect(html).not.toContain("Women");
  });
});
