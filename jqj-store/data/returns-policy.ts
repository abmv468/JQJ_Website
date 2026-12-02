import type { PolicySection } from "@/components/trust/PolicyPage";
import { RETURNS_DAYS } from "@/lib/policy";

export const returnPolicySections: PolicySection[] = [
  {
    title: "Eligibility Window",
    bullets: [
      `Return requests must be submitted within ${RETURNS_DAYS} days of delivery.`,
      `Exchange or resize requests for bracelets should be submitted within ${RETURNS_DAYS} days of delivery.`,
      "Items must be unused, unaltered, and returned with original packaging.",
    ],
  },
  {
    title: "Non-Returnable Items",
    bullets: [
      "Final sale or clearance items marked as non-returnable.",
      "Custom, personalized, or made-to-order pieces.",
      "Items showing wear, damage, or alterations not performed by JQD Group.",
      "Gift cards and digital products.",
    ],
  },
  {
    title: "How to Start a Return or Exchange",
    paragraphs: [
      "Email our returns team with your order number and reason for the request. If approved, we will provide next steps and return instructions.",
    ],
    bullets: [
      "Customers pay return shipping unless the item arrived damaged or incorrect.",
      "Use a trackable shipping service and keep proof of shipment until the return is processed.",
    ],
  },
  {
    id: "refund-timing",
    title: "Refund Timing",
    paragraphs: [
      "After we receive and inspect your return, approved refunds are issued to the original payment method within 5–10 business days.",
      "Original shipping fees are non-refundable unless required by law or due to our fulfillment error.",
    ],
  },
];
