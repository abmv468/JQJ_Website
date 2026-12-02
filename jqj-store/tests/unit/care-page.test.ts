import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import CarePage from "@/app/(store)/care/page";

vi.mock("next/navigation", () => ({ usePathname: () => "/care" }));
vi.mock("@/context/ShopExperienceContext", () => ({
  useShopExperience: () => null,
}));
vi.mock("next/image", () => ({
  default: ({
    src,
    alt,
    className,
  }: {
    src: string;
    alt: string;
    className?: string;
  }) => createElement("img", { src, alt, className }),
}));

describe("jewellery care page", () => {
  it("shows the locked customer-care image above the existing policy", () => {
    const html = renderToStaticMarkup(createElement(CarePage));
    const imageAt = html.indexOf('src="/images/customer-care.webp"');
    const dateAt = html.indexOf("Effective Date:");

    expect(
      existsSync(path.join(process.cwd(), "public/images/customer-care.webp")),
    ).toBe(true);
    expect(imageAt).toBeGreaterThan(-1);
    expect(dateAt).toBeGreaterThan(imageAt);
    expect(html).toContain('class="support-photo"');
    expect(html).toContain('alt=""');
    expect(html).toContain("Everyday Care");
    expect(html).toContain("Cleaning");
    expect(html).toContain("Storage");
    expect(html).toContain("July 28, 2026");
    expect(html).toContain(
      "Remove jewellery before swimming, showering, exercising, or sleeping.",
    );
    expect(html).toContain(
      "Wipe pieces gently with a soft, dry cloth after wear.",
    );
    expect(html).toContain(
      "Store each piece separately in a soft pouch or lined box to help prevent scratches, tangling, and unnecessary wear.",
    );
  });
});
