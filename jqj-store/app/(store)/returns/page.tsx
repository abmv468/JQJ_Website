import type { Metadata } from "next";
import PolicyPage from "@/components/trust/PolicyPage";
import { pageSocial } from "@/lib/page-social";
import { returnPolicySections } from "@/data/returns-policy";

const TITLE = "Returns, Resizes & Exchanges — Jewellery Quintessential";
const DESCRIPTION =
  "Understand JQD Group eligibility windows, return instructions, exchanges, resizing, and refund timing.";

export const metadata: Metadata = {
  title: "Returns, Resizes & Exchanges",
  alternates: { canonical: "/returns" },
  ...pageSocial({
    title: TITLE,
    description: DESCRIPTION,
    path: "/returns",
  }),
};

export default function ReturnsPage() {
  return (
    <PolicyPage
      title="Returns, Resizes & Exchanges"
      intro="If something is not the right fit, we are here to help with fair and transparent return and exchange support."
      effectiveDate="January 1, 2026"
      contactDetails={[
        {
          label: "Returns Team",
          value: "returns@jqdgroup.com",
          href: "mailto:returns@jqdgroup.com",
        },
      ]}
      sections={returnPolicySections}
    />
  );
}
