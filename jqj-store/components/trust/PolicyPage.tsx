import type { ReactNode } from "react";
import Link from "@/components/ui/ExperienceLink";
import SupportLayout from "./SupportLayout";

export type PolicyContactDetail = {
  label: string;
  value: string;
  href?: string;
};

export type PolicySection = {
  id?: string;
  title: string;
  paragraphs?: string[];
  bullets?: string[];
};

type PolicyPageProps = {
  title: string;
  intro: string;
  effectiveDate: string;
  contactDetails?: PolicyContactDetail[];
  sections: PolicySection[];
  disclaimer?: string;
  media?: ReactNode;
  children?: ReactNode;
};

export default function PolicyPage({
  title,
  intro,
  effectiveDate,
  contactDetails = [],
  sections,
  disclaimer,
  media,
  children,
}: PolicyPageProps) {
  return (
    <SupportLayout title={title} intro={intro}>
      {media}
      <div className="support-meta">
        <p>
          <span className="font-medium">Effective Date:</span> {effectiveDate}
        </p>
        {contactDetails.length > 0 && (
          <ul className="mt-4 space-y-2">
            {contactDetails.map((detail) => (
              <li key={detail.label}>
                <span className="font-medium">{detail.label}:</span>{" "}
                {detail.href ? (
                  <Link href={detail.href} className="support-text-link">
                    {detail.value}
                  </Link>
                ) : (
                  detail.value
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      {sections.length > 1 && (
        <nav aria-label="On this page" className="support-toc">
          <h2>On this page</h2>
          <ul>
            {sections.map((section, index) => (
              <li key={section.title}>
                <a href={`#${section.id ?? `policy-section-${index + 1}`}`}>
                  {section.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}
      {children}
      <div className="support-sections">
        {sections.map((section, index) => (
          <section
            key={section.title}
            id={section.id ?? `policy-section-${index + 1}`}
          >
            <h2>{section.title}</h2>
            {section.paragraphs?.map((paragraph) => (
              <p key={`${section.title}-${paragraph.slice(0, 20)}`}>
                {paragraph}
              </p>
            ))}
            {section.bullets && (
              <ul className="list-disc space-y-2 pl-5">
                {section.bullets.map((bullet) => (
                  <li key={`${section.title}-${bullet.slice(0, 20)}`}>
                    {bullet}
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>

      {disclaimer && <p className="support-disclaimer">{disclaimer}</p>}
    </SupportLayout>
  );
}
