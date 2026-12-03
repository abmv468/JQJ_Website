import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import AnnouncementBar from "@/components/layout/AnnouncementBar";
import { CurrencyProvider } from "@/context/CurrencyContext";
import { FREE_SHIPPING_THRESHOLD_USD } from "@/lib/shipping";

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);

function source(relative: string): string {
  return readFileSync(path.join(root, relative), "utf8");
}

describe("announcement bar", () => {
  const bar = source("components/layout/AnnouncementBar.tsx");
  const css = source("app/globals.css");
  const shell = source("components/layout/StoreShell.tsx");

  it("renders one centered sentence for the $250 worldwide threshold", () => {
    const html = renderToStaticMarkup(
      createElement(CurrencyProvider, null, createElement(AnnouncementBar)),
    );

    expect(FREE_SHIPPING_THRESHOLD_USD).toBe(250);
    expect(html).toContain("Free worldwide shipping on orders over $250.00.");
    expect(html).toContain('role="region"');
    expect(html).toContain('aria-label="Announcements"');
    expect(html).toContain("text-center");
    expect(html).toContain("bg-[#1c1c1c]");
    expect(html).toContain("text-white");
    expect(html).not.toContain("uppercase");
    expect(html).not.toContain("sticky");
    expect(html).not.toContain("<a ");
    expect(html).not.toContain("<button");
    expect(html).not.toContain("Premium natural gemstones");
    expect(html).not.toContain("Free resizing");
    expect(html).not.toContain("Complimentary shipping");
    expect(html).not.toContain("Stockholm");
    expect(html).not.toContain("$100");
  });

  it("keeps the shared threshold and drops the ticker", () => {
    expect(bar).toContain(
      "Free worldwide shipping on orders over ${formatFromUsd(FREE_SHIPPING_THRESHOLD_USD)}.",
    );
    expect(bar).toContain('from "@/lib/shipping"');
    expect(bar).not.toContain("uppercase");
    expect(bar).not.toContain("sticky");
    expect(bar).not.toContain("framer-motion");
    expect(bar).not.toContain("<marquee");
    expect(css).not.toContain("announcement-ticker");
    expect(css).not.toContain(".announcement-track");
    expect(css).not.toContain(".announcement-seam");

    const barAt = shell.indexOf("<AnnouncementBar />");
    const headerAt = shell.indexOf("<Header />");
    expect(barAt).toBeGreaterThan(-1);
    expect(headerAt).toBeGreaterThan(barAt);
  });
});
