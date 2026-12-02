export const HERO_HEADLINE_MAX = 120;

export type HeroContent = {
  imageUrl: string;
  headline: string;
  ctaHref: string;
  updatedAt: string | null;
};

export const DEFAULT_HERO: HeroContent = {
  imageUrl: "/products/hero-image.jpg",
  headline: "Natural Stones. Cultured Design.",
  ctaHref: "/women",
  updatedAt: null,
};

export function heroIsCustomized(hero: HeroContent): boolean {
  return (
    hero.updatedAt != null &&
    (hero.imageUrl !== DEFAULT_HERO.imageUrl ||
      hero.headline !== DEFAULT_HERO.headline ||
      hero.ctaHref !== DEFAULT_HERO.ctaHref)
  );
}

export function validateHeroHeadline(value: string): string | null {
  const headline = value.trim();
  if (!headline) return "Enter a headline.";
  if (headline.length > HERO_HEADLINE_MAX) {
    return "Headline must be 120 characters or fewer.";
  }
  return null;
}

export function validateHeroDestination(value: string): string | null {
  const href = value.trim();
  if (!href) return "Enter a destination URL.";
  if (
    href.startsWith("/") &&
    !href.startsWith("//") &&
    !href.includes("\\") &&
    !href.includes(" ")
  ) {
    return null;
  }
  try {
    const url = new URL(href);
    if (url.protocol === "https:" || url.protocol === "http:") return null;
  } catch {
    return "Use a site path such as /new, or an http(s) URL.";
  }
  return "Use a site path such as /new, or an http(s) URL.";
}

export function normalizeHeroDraft(input: {
  headline: string;
  ctaHref: string;
  imageUrl: string;
  updatedAt?: string | null;
}): { ok: true; hero: HeroContent } | { ok: false; error: string } {
  const headlineError = validateHeroHeadline(input.headline);
  if (headlineError) return { ok: false, error: headlineError };
  const hrefError = validateHeroDestination(input.ctaHref);
  if (hrefError) return { ok: false, error: hrefError };

  const imageUrl = input.imageUrl.trim();
  if (
    !imageUrl.startsWith("/") ||
    imageUrl.startsWith("//") ||
    imageUrl.includes("..") ||
    imageUrl.includes("\\")
  ) {
    return { ok: false, error: "Hero image must be a site image." };
  }

  return {
    ok: true,
    hero: {
      imageUrl,
      headline: input.headline.trim(),
      ctaHref: input.ctaHref.trim(),
      updatedAt: input.updatedAt ?? null,
    },
  };
}
