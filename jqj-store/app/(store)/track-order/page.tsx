import type { Metadata } from "next";
import SupportLayout from "@/components/trust/SupportLayout";
import Link from "@/components/ui/ExperienceLink";
import { pageSocial } from "@/lib/page-social";

export const metadata: Metadata = {
  title: "Track my Order",
  alternates: { canonical: "/track-order" },
  ...pageSocial({
    title: "Track my Order | Jewellery Quintessential",
    description:
      "Find your shipping email, view account order history, and get help with a Jewellery Quintessential delivery.",
    path: "/track-order",
  }),
};

export default function TrackOrderPage() {
  return (
    <SupportLayout
      title="Track my Order"
      intro="Find your latest dispatch update or get help with a delivery. You do not need an account to contact us about an order."
    >
      <div className="support-tiles">
        <section className="support-panel">
          <h2>Check your shipping email</h2>
          <p>
            Use the tracking details in your dispatch email for carrier updates.
            Tracking may take up to 24 hours to appear after label creation.
          </p>
        </section>
        <section className="support-panel">
          <h2>View account orders</h2>
          <p>
            Sign in to see orders linked to your account. Guest orders may not
            appear in account history.
          </p>
          <Link href="/account" className="support-button mt-4">
            View my orders
          </Link>
        </section>
      </div>
      <div className="support-sections">
        <section>
          <h2>No dispatch email yet?</h2>
          <p>
            Check your spam folder and the email address used at checkout.
            In-stock orders are typically processed within 1-3 business days;
            custom or resized pieces can take longer.
          </p>
          <Link
            href="/shipping"
            className="support-text-link inline-block mt-3"
          >
            Check processing and delivery times
          </Link>
        </section>
        <section>
          <h2>Need us to check a delivery?</h2>
          <p>
            Email shipping support with your order number and the email address
            used at checkout. If tracking shows delivered but your parcel has
            not arrived, contact us within 5 days so we can assist with a
            carrier claim.
          </p>
          <Link
            href="mailto:shipping@jqdgroup.com?subject=Order%20tracking%20enquiry"
            className="support-button mt-4"
          >
            Email shipping support
          </Link>
          <p className="mt-3">
            Never send payment card details or account passwords.
          </p>
        </section>
      </div>
    </SupportLayout>
  );
}
