import type { Metadata } from "next";
import ShopEditLanding from "@/components/home/ShopEditLanding";
import { pageTwitter } from "@/lib/page-social";

const TITLE = "Women's Natural Stone Jewellery — Jewellery Quintessential";
const DESCRIPTION = "Explore natural stone jewellery for women.";
export const metadata: Metadata = {
  title: "Women's Natural Stone Jewellery",
  description: DESCRIPTION,
  alternates: { canonical: "/women" },
  openGraph: { title: TITLE, description: DESCRIPTION, url: "/women" },
  twitter: pageTwitter(TITLE, DESCRIPTION),
};

export default function WomenPage() {
  return <ShopEditLanding edit="women" />;
}
