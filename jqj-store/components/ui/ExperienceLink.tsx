"use client";

import type { ComponentProps } from "react";
import Link from "next/link";
import { useShopExperience } from "@/context/ShopExperienceContext";
import { experienceHref } from "@/lib/shop-experience";

export default function ExperienceLink({
  href,
  preserveExperience = true,
  ...props
}: ComponentProps<typeof Link> & { preserveExperience?: boolean }) {
  const experience = useShopExperience();
  return (
    <Link
      href={
        typeof href === "string" && preserveExperience
          ? experienceHref(href, experience)
          : href
      }
      {...props}
    />
  );
}
