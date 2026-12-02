import type { Metadata } from "next";
import PolicyPage from "@/components/trust/PolicyPage";
import { pageSocial } from "@/lib/page-social";

const TITLE = "Jewellery Repairs — Jewellery Quintessential";
const DESCRIPTION =
  "Request support for a Jewellery Quintessential jewellery repair, including how to share photos, order details, and available service options.";

export const metadata: Metadata = {
  title: "Jewellery Repairs",
  alternates: { canonical: "/repair" },
  ...pageSocial({
    title: TITLE,
    description: DESCRIPTION,
    path: "/repair",
  }),
};

export default function RepairPage() {
  return (
    <PolicyPage
      title="Warranty & Repairs"
      intro="Jewellery is made to be worn. When a piece needs attention, our support team can help assess the available repair options."
      effectiveDate="July 28, 2026"
      contactDetails={[
        {
          label: "Repair Support",
          value: "support@jqdgroup.com",
          href: "mailto:support@jqdgroup.com",
        },
      ]}
      sections={[
        {
          title: "Check Warranty Cover",
          paragraphs: [
            "For a warranty enquiry, send your order details and photos to support. Ask us to confirm any cover that applies to your piece and the available options before sending it for assessment.",
          ],
        },
        {
          title: "Request an Assessment",
          paragraphs: [
            "Email support with your order number, a short description of the issue, and clear photos of the piece. We will review the request and confirm the available next steps.",
          ],
        },
        {
          title: "What We Can Review",
          bullets: [
            "Broken or stretched elastic cord.",
            "Loose components, clasps, or hardware.",
            "Wear that may need professional cleaning or restoration.",
          ],
        },
        {
          title: "Timing & Costs",
          paragraphs: [
            "Repair availability, timing, and costs vary by piece and condition. We will provide details before any work begins. Damage from normal wear, accidents, or third-party alterations may not be covered.",
          ],
        },
      ]}
    />
  );
}
