import type { Metadata } from "next";
import CollectionView from "@/components/product/CollectionView";
import {
  getLimitedEditionProducts,
  getProductsByCategory,
} from "@/data/products";
import { pageTwitter } from "@/lib/page-social";
import { selectProposedShopEdit } from "@/data/proposed-shop-edits";
import { parseShopEdit } from "@/lib/shop-experience";

const TITLE = "Natural Stone Bracelets — Jewellery Quintessential";
const DESCRIPTION =
  "Explore natural stone bracelets designed for everyday wear, thoughtful gifting, and a personal fit.";

export function generateMetadata({
  searchParams,
}: {
  searchParams: {
    stone?: string;
    tag?: string;
    q?: string;
    experience?: string;
  };
}): Metadata {
  const isFiltered = Boolean(
    searchParams.stone ||
    searchParams.tag ||
    searchParams.q ||
    searchParams.experience,
  );

  return {
    title: "Natural Stone Bracelets",
    description: DESCRIPTION,
    alternates: { canonical: "/bracelets" },
    // Omit robots when unfiltered. An explicit `undefined` replaces the root
    // layout robots and drops index, follow and the googleBot preview directives.
    ...(isFiltered ? { robots: { index: false, follow: true } } : {}),
    openGraph: {
      title: TITLE,
      description: DESCRIPTION,
      url: "/bracelets",
    },
    twitter: pageTwitter(TITLE, DESCRIPTION),
  };
}

export default function BraceletsPage({
  searchParams,
}: {
  searchParams: {
    stone?: string;
    tag?: string;
    q?: string;
    experience?: string;
  };
}) {
  const experience = parseShopEdit(searchParams.experience);
  const items =
    searchParams.tag === "limited"
      ? getLimitedEditionProducts()
      : getProductsByCategory("bracelets");

  return (
    <CollectionView
      key={experience ?? "all"}
      title="Bracelets"
      limitedTitle="Limited Edition"
      subtitle="Museum-inspired bracelet designs with carefully selected natural stones and considered finishing."
      products={selectProposedShopEdit(items, experience)}
      editorialSections={[
        {
          title: "Natural stone bracelets for everyday wear",
          paragraphs: [
            "Jewellery Quintessential bracelets are selected for natural colour, texture, and a presence that works with everyday dressing. Each piece is finished to highlight the individual character of its stones rather than flatten it into a uniform look.",
            "Choose a smaller bead profile for a quieter stack, or a more substantial stone when you want a single piece to carry the outfit. Natural variation in tone and pattern is part of the material, so every bracelet has its own character.",
          ],
          links: [
            { label: "Find your bracelet size", href: "/measure" },
            { label: "Read jewellery care guidance", href: "/care" },
          ],
        },
        {
          title: "A considered fit and finish",
          paragraphs: [
            "A comfortable bracelet begins with an accurate wrist measurement. Share your measurement and preferred fit when ordering so the piece can sit close, everyday-comfortable, or relaxed according to how you wear jewellery.",
            "For gifting or first-time collecting, review our shipping and return details before ordering. The support pages explain processing, delivery, resizing, and eligibility in one place.",
          ],
          links: [
            { label: "Shipping information", href: "/shipping" },
            { label: "Returns and resizing", href: "/returns" },
          ],
        },
      ]}
      initialStone={searchParams.stone}
      initialTag={searchParams.tag}
      initialQuery={searchParams.q}
    />
  );
}
