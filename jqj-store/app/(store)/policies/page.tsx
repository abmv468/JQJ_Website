import type { Metadata } from "next";
import SupportLayout from "@/components/trust/SupportLayout";
import Link from "@/components/ui/ExperienceLink";
import { policyLinks } from "@/data/support-navigation";
import { pageSocial } from "@/lib/page-social";

export const metadata: Metadata = {
  title: "Policies",
  alternates: { canonical: "/policies" },
  ...pageSocial({
    title: "Policies | Jewellery Quintessential",
    description:
      "Read our shipping, refund, privacy, and service policies before placing your jewellery order.",
    path: "/policies",
  }),
};

export default function PoliciesPage() {
  return (
    <SupportLayout
      title="Our policies"
      intro="The details behind your purchase, in one place. Choose a topic to read the full policy."
    >
      <div className="support-tiles">
        {policyLinks.map((link) => (
          <Link className="support-tile" key={link.href} href={link.href}>
            <span>{link.label}</span>
            <span>{link.description}</span>
          </Link>
        ))}
      </div>
    </SupportLayout>
  );
}
