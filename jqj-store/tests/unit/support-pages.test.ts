import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { braceletMeasurement } from "@/lib/bracelet-sizing";
import { helpLinks, policyLinks } from "@/data/support-navigation";
import { returnPolicySections } from "@/data/returns-policy";
import { RETURNS_DAYS } from "@/lib/policy";
import sitemap from "@/app/sitemap";
import { metadata as helpMetadata } from "@/app/(store)/help/page";
import { metadata as policyMetadata } from "@/app/(store)/policies/page";
import { metadata as giftMetadata } from "@/app/(store)/gift-packaging/page";
import { metadata as trackMetadata } from "@/app/(store)/track-order/page";
import { metadata as refundMetadata } from "@/app/(store)/refund-policy/page";
import FaqsPage from "@/app/(store)/faqs/page";
import ReturnsPage from "@/app/(store)/returns/page";
import RefundPage from "@/app/(store)/refund-policy/page";
import MeasurePage from "@/app/(store)/measure/page";
import SizeCalculator from "@/components/trust/SizeCalculator";

vi.mock("next/navigation", () => ({ usePathname: () => "/help" }));
vi.mock("@/context/ShopExperienceContext", () => ({
  useShopExperience: () => null,
}));
vi.mock("next/image", () => ({ default: () => null }));

describe("bracelet fit guidance", () => {
  it("renders the three measurement illustrations with readable instructions", () => {
    const html = renderToStaticMarkup(createElement(MeasurePage));
    expect(html.match(/<figure>/g)).toHaveLength(3);
    expect(html.match(/aria-hidden="true" focusable="false"/g)).toHaveLength(3);
    expect(html).toContain("Wrap the tape or paper around your wrist");
    expect(html).toContain("Mark where the ends meet");
    expect(html).toContain(
      "Lay the paper flat and measure from the end to your mark.",
    );
    expect(html).toContain("Find your preferred fit");
  });

  it("uses the approved approximate allowances in each unit", () => {
    expect(braceletMeasurement("16", "cm", "close")).toEqual({
      ok: true,
      length: 16,
    });
    expect(braceletMeasurement("16", "cm", "everyday")).toEqual({
      ok: true,
      length: 17.25,
    });
    expect(braceletMeasurement("16", "cm", "relaxed")).toEqual({
      ok: true,
      length: 18.5,
    });
    expect(braceletMeasurement("6.5", "in", "close")).toEqual({
      ok: true,
      length: 6.5,
    });
    expect(braceletMeasurement("6.5", "in", "everyday")).toEqual({
      ok: true,
      length: 7,
    });
    expect(braceletMeasurement("6.5", "in", "relaxed")).toEqual({
      ok: true,
      length: 7.5,
    });
  });

  it.each(["", " ", "0", "-1", "NaN", "Infinity", "hello"])(
    "reports invalid measurement %j",
    (value) => {
      expect(braceletMeasurement(value, "cm", "everyday")).toEqual({
        ok: false,
        error: "Enter a wrist measurement greater than zero.",
      });
    },
  );
});

describe("customer care content and discovery", () => {
  it("keeps client-only tools disabled in the initial server HTML", () => {
    const faq = renderToStaticMarkup(createElement(FaqsPage));
    const calculator = renderToStaticMarkup(createElement(SizeCalculator));
    expect(faq).toMatch(/id="faq-search"[^>]*disabled=""/);
    expect(calculator).toMatch(/id="wrist-measurement"[^>]*disabled=""/);
    expect(calculator).toMatch(/type="submit"[^>]*disabled=""/);
  });
  it("only links to real help and policy routes", () => {
    for (const link of [...helpLinks, ...policyLinks]) {
      expect(
        existsSync(
          path.join(
            process.cwd(),
            "app",
            "(store)",
            link.href.slice(1),
            "page.tsx",
          ),
        ),
      ).toBe(true);
    }
  });

  it("publishes canonical, social and sitemap entries for the new pages", () => {
    const entries = sitemap();
    for (const [url, metadata] of [
      ["/help", helpMetadata],
      ["/policies", policyMetadata],
      ["/gift-packaging", giftMetadata],
      ["/track-order", trackMetadata],
      ["/refund-policy", refundMetadata],
    ] as const) {
      expect(metadata.alternates?.canonical).toBe(url);
      expect(metadata.openGraph).toMatchObject({ url });
      expect(entries.some((entry) => new URL(entry.url).pathname === url)).toBe(
        true,
      );
    }
  });

  it("keeps return and refund conditions in sync", () => {
    expect(RETURNS_DAYS).toBe(30);
    const returns = renderToStaticMarkup(createElement(ReturnsPage));
    const refunds = renderToStaticMarkup(createElement(RefundPage));
    for (const section of returnPolicySections) {
      for (const text of [
        ...(section.paragraphs ?? []),
        ...(section.bullets ?? []),
      ]) {
        const encoded = renderToStaticMarkup(
          createElement("p", null, text),
        ).slice(3, -4);
        expect(returns).toContain(encoded);
        expect(refunds).toContain(encoded);
      }
    }
    expect(refunds).toContain('id="refund-timing"');
    expect(refunds).toContain("5–10 business days");
    expect(refunds).toContain("unless the item arrived damaged or incorrect");
  });

  it("renders every structured FAQ answer in a native disclosure", () => {
    const html = renderToStaticMarkup(createElement(FaqsPage));
    const match = html.match(
      /<script type="application\/ld\+json">(.+?)<\/script>/,
    );
    expect(match).not.toBeNull();
    const schema = JSON.parse(match![1]) as {
      mainEntity: { name: string; acceptedAnswer: { text: string } }[];
    };
    expect(schema.mainEntity).toHaveLength(12);
    expect(html.match(/<details/g)).toHaveLength(12);
    for (const question of schema.mainEntity) {
      const answer = renderToStaticMarkup(
        createElement("p", null, question.acceptedAnswer.text),
      );
      expect(html).toContain(answer);
    }
  });
});
