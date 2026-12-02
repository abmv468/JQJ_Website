import Image from "next/image";
import type { Metadata } from "next";
import SupportLayout from "@/components/trust/SupportLayout";
import Link from "@/components/ui/ExperienceLink";
import { helpLinks } from "@/data/support-navigation";
import { pageSocial } from "@/lib/page-social";

export const metadata: Metadata = {
  title: "Customer Care",
  alternates: { canonical: "/help" },
  ...pageSocial({
    title: "Customer Care | Jewellery Quintessential",
    description:
      "Find help with sizing, gifting, delivery, returns, and caring for your Jewellery Quintessential pieces.",
    path: "/help",
  }),
};

export default function HelpPage() {
  return (
    <SupportLayout
      title="Need Help?"
      intro="From finding your fit to looking after a favourite piece. Start with what you need today."
    >
      <Image
        className="support-photo"
        src="/images/customer-care.webp"
        alt=""
        width={1536}
        height={1024}
        sizes="(min-width: 1024px) 850px, 100vw"
        priority
      />
      <div className="support-tiles">
        {helpLinks
          .filter((link) => link.href !== "/help")
          .map((link) => (
            <Link className="support-tile" key={link.href} href={link.href}>
              <span>{link.label}</span>
              <span>{link.description}</span>
            </Link>
          ))}
        <Link className="support-tile" href="/policies">
          <span>Our policies</span>
          <span>
            Clear information about shipping, refunds, privacy, and your
            purchase.
          </span>
        </Link>
      </div>
    </SupportLayout>
  );
}
