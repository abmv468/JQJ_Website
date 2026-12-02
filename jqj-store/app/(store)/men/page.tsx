import type { Metadata } from "next";
import ShopEditLanding from "@/components/home/ShopEditLanding";
import { pageTwitter } from "@/lib/page-social";

const TITLE = "Men's Natural Stone Jewellery — Jewellery Quintessential";
const DESCRIPTION = "Explore natural stone jewellery for men.";
export const metadata: Metadata = {
  title: "Men's Natural Stone Jewellery",
  description: DESCRIPTION,
  alternates: { canonical: "/men" },
  openGraph: { title: TITLE, description: DESCRIPTION, url: "/men" },
  twitter: pageTwitter(TITLE, DESCRIPTION),
};

export default function MenPage() {
  return <ShopEditLanding edit="men" />;
}
