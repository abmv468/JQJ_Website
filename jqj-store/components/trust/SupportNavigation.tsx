"use client";

import { usePathname } from "next/navigation";
import Link from "@/components/ui/ExperienceLink";
import { helpLinks, policyLinks } from "@/data/support-navigation";

export default function SupportNavigation() {
  const pathname = usePathname();

  return (
    <nav aria-label="Help and policies" className="support-navigation">
      {[
        { title: "Need Help?", links: helpLinks },
        { title: "Policy", links: policyLinks },
      ].map((group) => (
        <div key={group.title}>
          <h2>{group.title}</h2>
          <ul>
            {group.links.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  aria-current={pathname === link.href ? "page" : undefined}
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}
