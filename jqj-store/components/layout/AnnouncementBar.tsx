"use client";

import { useCurrency } from "@/context/CurrencyContext";
import { FREE_SHIPPING_THRESHOLD_USD } from "@/lib/shipping";

export default function AnnouncementBar() {
  const { formatFromUsd } = useCurrency();
  const message = `Free worldwide shipping on orders over ${formatFromUsd(FREE_SHIPPING_THRESHOLD_USD)}.`;

  return (
    <div
      className="announcement-bar relative w-full border-b border-white/8 bg-[#1c1c1c] text-white"
      role="region"
      aria-label="Announcements"
    >
      <p className="mx-auto max-w-[35rem] px-2.5 py-[1em] text-center font-heading text-[0.75rem] font-normal leading-normal tracking-[0.02em] sm:text-[0.8125rem] sm:leading-[1.5]">
        {message}
      </p>
    </div>
  );
}
