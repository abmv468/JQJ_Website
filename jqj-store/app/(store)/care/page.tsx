import Image from "next/image";
import type { Metadata } from "next";
import PolicyPage from "@/components/trust/PolicyPage";
import { pageSocial } from "@/lib/page-social";

const TITLE = "Natural Stone Jewellery Care — Jewellery Quintessential";
const DESCRIPTION =
  "Learn how to clean, store, and care for natural stone jewellery from Jewellery Quintessential.";

export const metadata: Metadata = {
  title: "Natural Stone Jewellery Care",
  alternates: { canonical: "/care" },
  ...pageSocial({
    title: TITLE,
    description: DESCRIPTION,
    path: "/care",
  }),
};

export default function CarePage() {
  return (
    <PolicyPage
      title="Jewellery Care"
      intro="Natural stone pieces deserve a little care. These simple habits help preserve their finish and character."
      effectiveDate="July 28, 2026"
      media={
        <Image
          className="support-photo"
          src="/images/customer-care.webp"
          alt=""
          width={1536}
          height={1024}
          sizes="(min-width: 1024px) 850px, 100vw"
          priority
        />
      }
      sections={[
        {
          title: "Everyday Care",
          bullets: [
            "Remove jewellery before swimming, showering, exercising, or sleeping.",
            "Avoid perfume, lotion, hairspray, and household chemicals while wearing your piece.",
            "Put jewellery on after applying cosmetics and fragrance.",
          ],
        },
        {
          title: "Cleaning",
          bullets: [
            "Wipe pieces gently with a soft, dry cloth after wear.",
            "Do not use ultrasonic cleaners, steam, or harsh chemical cleaners on natural stones.",
            "Contact support before using any cleaner if you are unsure whether it is suitable for your piece.",
          ],
        },
        {
          title: "Storage",
          paragraphs: [
            "Store each piece separately in a soft pouch or lined box to help prevent scratches, tangling, and unnecessary wear.",
          ],
        },
      ]}
    />
  );
}
