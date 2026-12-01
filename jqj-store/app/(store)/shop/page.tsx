import type { Metadata } from "next";
import CollectionView from "@/components/product/CollectionView";
import { products } from "@/data/products";
import { selectProposedShopEdit } from "@/data/proposed-shop-edits";
import { parseShopEdit } from "@/lib/shop-experience";
import { pageTwitter } from "@/lib/page-social";

const TITLE = "Shop All Natural Stone Jewellery — Jewellery Quintessential";
const DESCRIPTION =
  "Explore all Jewellery Quintessential bracelets and necklaces.";

type ShopSearchParams = {
  stone?: string;
  tag?: string;
  q?: string;
  experience?: string;
};

export function generateMetadata({
  searchParams,
}: {
  searchParams: ShopSearchParams;
}): Metadata {
  return {
    title: "Shop All Natural Stone Jewellery",
    description: DESCRIPTION,
    alternates: { canonical: "/shop" },
    openGraph: { title: TITLE, description: DESCRIPTION, url: "/shop" },
    twitter: pageTwitter(TITLE, DESCRIPTION),
    robots: Object.values(searchParams).some(Boolean)
      ? { index: false, follow: true }
      : undefined,
  };
}

export default function ShopPage({
  searchParams,
}: {
  searchParams: ShopSearchParams;
}) {
  const experience = parseShopEdit(searchParams.experience);
  return (
    <CollectionView
      key={experience ?? "all"}
      title="Shop All"
      subtitle="Explore our collection of natural stone jewellery."
      products={selectProposedShopEdit(products, experience)}
      initialStone={searchParams.stone}
      initialTag={searchParams.tag}
      initialQuery={searchParams.q}
    />
  );
}
