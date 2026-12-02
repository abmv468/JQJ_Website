import type { ReactNode } from "react";
import Link from "@/components/ui/ExperienceLink";
import { SUPPORT_EMAIL } from "@/lib/auth/brand";
import SupportNavigation from "./SupportNavigation";

export default function SupportLayout({
  title,
  intro,
  children,
}: {
  title: string;
  intro: string;
  children: ReactNode;
}) {
  return (
    <div className="support-surface">
      <div className="container-site py-8 md:py-14">
        <nav aria-label="Breadcrumb" className="support-breadcrumb">
          <Link href="/">Home</Link>
          <span aria-hidden="true">/</span>
          <Link href="/help">Customer care</Link>
        </nav>
        <div className="support-layout">
          <div className="support-content">
            <header className="support-heading">
              <h1>{title}</h1>
              <p>{intro}</p>
            </header>
            {children}
            <aside
              className="support-contact"
              aria-label="Customer care contact"
            >
              <div>
                <h2>Let us help you</h2>
                <p>
                  Share your product name or order number so we can point you in
                  the right direction.
                </p>
              </div>
              <Link className="support-button" href={`mailto:${SUPPORT_EMAIL}`}>
                Email customer care
              </Link>
            </aside>
          </div>
          <SupportNavigation />
        </div>
      </div>
    </div>
  );
}
