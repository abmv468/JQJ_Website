"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useShopExperience } from "@/context/ShopExperienceContext";

export default function ShopExperienceNav() {
  const experience = useShopExperience();
  const pathname = usePathname();
  const links = [
    { href: "/women", label: "Women", current: experience === "women" },
    { href: "/men", label: "Men", current: experience === "men" },
    {
      href: "/shop",
      label: "Shop all",
      current: pathname === "/shop" && !experience,
    },
  ];

  return (
    <nav
      aria-label="Shop experiences"
      className="border-b border-white/10 bg-black"
    >
      <div className="container-site flex items-center justify-center gap-8">
        {links.map(({ href, label, current }) => (
          <Link
            key={href}
            href={href}
            aria-current={current ? "true" : undefined}
            className={`border-b py-3 font-heading text-xs uppercase tracking-wider2 transition-colors motion-reduce:transition-none ${
              current
                ? "border-brand-gold text-white"
                : "border-transparent text-white/70 hover:text-white"
            }`}
          >
            {label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
