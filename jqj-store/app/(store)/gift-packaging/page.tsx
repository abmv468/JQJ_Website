import type { Metadata } from "next";
import SupportLayout from "@/components/trust/SupportLayout";
import Link from "@/components/ui/ExperienceLink";
import { SUPPORT_EMAIL } from "@/lib/auth/brand";
import { pageSocial } from "@/lib/page-social";

export const metadata: Metadata = {
  title: "Gift Packaging",
  alternates: { canonical: "/gift-packaging" },
  ...pageSocial({
    title: "Gift Packaging | Jewellery Quintessential",
    description:
      "Plan a jewellery gift with guidance on packaging questions, bracelet sizing, and delivery.",
    path: "/gift-packaging",
  }),
};

export default function GiftPackagingPage() {
  return (
    <SupportLayout
      title="Gift Packaging"
      intro="A thoughtful gift begins with the right piece. Let us help you confirm the details before you order."
    >
      <section className="support-panel">
        <h2>Confirm the presentation</h2>
        <p>
          Contact customer care with the product name or link to confirm the
          packaging supplied with that piece. If you would like gift wrapping, a
          message, or a particular presentation, ask us to confirm availability
          and any cost before checkout.
        </p>
        <Link
          className="support-button mt-5"
          href={`mailto:${SUPPORT_EMAIL}?subject=Gift%20packaging%20enquiry`}
        >
          Ask about packaging
        </Link>
      </section>
      <div className="support-sections">
        <section>
          <h2>Choosing a bracelet for someone else</h2>
          <p>
            A wrist measurement is more useful than guessing from appearance.
            Our size guide explains close, everyday, and relaxed fits.
          </p>
          <Link className="support-text-link inline-block mt-3" href="/measure">
            Read the size guide
          </Link>
        </section>
        <section>
          <h2>Planning for an occasion</h2>
          <p>
            Check processing and delivery times before ordering. Share the
            destination and occasion date with customer care if you need advice;
            an enquiry does not guarantee a delivery date.
          </p>
          <Link
            className="support-text-link inline-block mt-3"
            href="/shipping"
          >
            Read the shipping policy
          </Link>
        </section>
        <section>
          <h2>Keep the original packaging</h2>
          <p>
            Eligible returns require unused, unaltered items with their original
            packaging. Review the full eligibility and exclusions before
            choosing a gift.
          </p>
          <Link className="support-text-link inline-block mt-3" href="/returns">
            Returns and exchanges
          </Link>
        </section>
      </div>
    </SupportLayout>
  );
}
