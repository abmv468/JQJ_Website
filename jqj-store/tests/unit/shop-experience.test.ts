import { describe, expect, it } from "vitest";
import { experienceHref, shopExperience } from "@/lib/shop-experience";

describe("shopping experience URLs", () => {
  it("uses explicit landing routes and ignores invalid parameters", () => {
    expect(shopExperience("/women", "men")).toBe("women");
    expect(shopExperience("/men", "women")).toBe("men");
    expect(shopExperience("/", "women")).toBeNull();
    expect(shopExperience("/bracelets", "women")).toBe("women");
    expect(shopExperience("/bracelets", "other")).toBeNull();
    expect(shopExperience("/products/a", null)).toBeNull();
  });

  it("preserves filters and fragments while carrying the selection", () => {
    expect(
      experienceHref("/bracelets?stone=Agate#catalog-search", "women"),
    ).toBe("/bracelets?stone=Agate&experience=women#catalog-search");
    expect(experienceHref("/new?experience=men", "women")).toBe(
      "/new?experience=women",
    );
    expect(experienceHref("/products/example", "men")).toBe(
      "/products/example?experience=men",
    );
  });

  it("leaves neutral, switching, and external links unchanged", () => {
    expect(experienceHref("/", "women")).toBe("/");
    expect(experienceHref("/men", "women")).toBe("/men");
    expect(experienceHref("https://example.com/a", "women")).toBe(
      "https://example.com/a",
    );
    expect(experienceHref("//example.com/a", "women")).toBe("//example.com/a");
    expect(experienceHref("/bracelets?q=jade", null)).toBe("/bracelets?q=jade");
  });
});
