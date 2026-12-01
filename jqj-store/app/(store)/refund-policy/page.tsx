import type { Metadata } from "next";
import PolicyPage from "@/components/trust/PolicyPage";
import Link from "@/components/ui/ExperienceLink";
import { returnPolicySections } from "@/data/returns-policy";
import { pageSocial } from "@/lib/page-social";

export const metadata: Metadata = {
  title: "Refund Policy",
  alternates: { canonical: "/refund-policy" },
  ...pageSocial({
    title: "Refund Policy | Jewellery Quintessential",
    description:
      "Read the eligibility, return process, and timing for approved Jewellery Quintessential refunds.",
    path: "/refund-policy",
  }),
};

export default function RefundPolicyPage() {
  return (
    <PolicyPage
      title="Refund Policy"
      intro="Understand the return conditions and what happens after an approved return reaches us."
      effectiveDate="January 1, 2026"
      contactDetails={[
        {
          label: "Returns Team",
          value: "returns@jqdgroup.com",
          href: "mailto:returns@jqdgroup.com",
        },
      ]}
      sections={returnPolicySections}
    >
      <p className="support-disclaimer">
        These are the same refund terms included in our{" "}
        <Link className="support-text-link" href="/returns">
          Returns, Resizes &amp; Exchanges policy
        </Link>
        .
      </p>
    </PolicyPage>
  );
}
