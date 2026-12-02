import Link from "next/link";
import Image from "next/image";
import { unstable_noStore as noStore } from "next/cache";
import { ArrowRight, Check } from "lucide-react";
import { RETURNS_DAYS } from "@/lib/policy";
import {
  heroIsCustomized,
  type HeroContent,
} from "@/lib/storefront/hero-content";
import { readStorefrontHero } from "@/lib/storefront/hero-file";

const guarantees = [
  "Tailored to your preferred fit",
  `${RETURNS_DAYS}-day returns`,
  "Museum-inspired since 2015",
];

function LockedHero() {
  return (
    <section className="container-site pt-6 sm:pt-8">
      <div className="relative min-h-[540px] overflow-hidden border border-white/10 bg-black shadow-[0_36px_100px_rgba(0,0,0,0.34)] sm:min-h-[620px]">
        <Image
          src="/products/hero-image.jpg"
          alt="Model wearing a red bead bracelet by Jewellery Quintessential"
          fill
          priority
          sizes="100vw"
          className="object-cover object-center"
        />
        <div className="absolute inset-0 bg-black/62" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_16%_20%,rgba(187,157,123,0.16),transparent_28%),radial-gradient(circle_at_80%_18%,rgba(24,76,82,0.24),transparent_30%)]" />
        <div className="container-site relative z-10 flex min-h-[540px] items-center justify-center py-12 sm:min-h-[620px] sm:py-20">
          <div className="max-w-[58rem] text-center">
            <div className="flex flex-col">
              <h1 className="order-1 font-heading text-[2rem] font-light leading-[1.02] text-white sm:order-2 sm:mt-6 sm:text-5xl lg:text-[5.6rem]">
                Natural Stones. Cultured Design.
              </h1>
              <p className="order-2 mt-5 px-2 font-heading text-[11px] uppercase tracking-[0.18em] text-brand-gold-light sm:order-1 sm:mt-0 sm:px-0 sm:text-sm sm:tracking-[0.22em]">
                Designed in Hong Kong · Natural stones
              </p>
            </div>
            <p className="mx-auto mt-6 max-w-3xl text-[15px] leading-7 text-white/74 sm:mt-7 sm:text-lg">
              Bracelets and necklaces shaped by Eastern heritage,
              museum-inspired restraint, and the quiet character of natural
              gemstones.
            </p>

            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href="/new" className="btn-gold">
                Shop new arrivals
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/bracelets" className="btn-secondary">
                Explore bracelets
              </Link>
            </div>

            <ul className="mx-auto mt-8 flex max-w-3xl flex-col items-start gap-4 sm:mt-10 sm:items-center">
              {guarantees.map((g) => (
                <li
                  key={g}
                  className="inline-flex items-center gap-3 text-left text-white/84 sm:text-center"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-brand-gold/35 bg-brand-gold/10">
                    <Check className="h-4 w-4 text-brand-gold" />
                  </span>
                  <span className="text-base leading-7">{g}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

function PublishedHero({ hero }: { hero: HeroContent }) {
  return (
    <section className="container-site pt-6 sm:pt-8">
      <div className="relative min-h-[540px] overflow-hidden border border-white/10 bg-black shadow-[0_36px_100px_rgba(0,0,0,0.34)] sm:min-h-[620px]">
        <Image
          src={hero.imageUrl}
          alt="Model wearing a red bead bracelet by Jewellery Quintessential"
          fill
          priority
          sizes="100vw"
          className="object-cover object-center"
        />
        <div className="absolute inset-0 bg-black/62" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_16%_20%,rgba(187,157,123,0.16),transparent_28%),radial-gradient(circle_at_80%_18%,rgba(24,76,82,0.24),transparent_30%)]" />
        <div className="container-site relative z-10 flex min-h-[540px] items-center justify-center py-12 sm:min-h-[620px] sm:py-20">
          <div className="max-w-[58rem] text-center">
            <div className="flex flex-col">
              <h1 className="order-1 font-heading text-[2rem] font-light leading-[1.02] text-white sm:order-2 sm:mt-6 sm:text-5xl lg:text-[5.6rem]">
                {hero.headline}
              </h1>
              <p className="order-2 mt-5 px-2 font-heading text-[11px] uppercase tracking-[0.18em] text-brand-gold-light sm:order-1 sm:mt-0 sm:px-0 sm:text-sm sm:tracking-[0.22em]">
                Designed in Hong Kong · Natural stones
              </p>
            </div>
            <p className="mx-auto mt-6 max-w-3xl text-[15px] leading-7 text-white/74 sm:mt-7 sm:text-lg">
              Bracelets and necklaces shaped by Eastern heritage,
              museum-inspired restraint, and the quiet character of natural
              gemstones.
            </p>

            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href={hero.ctaHref} className="btn-gold">
                Shop new arrivals
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/bracelets" className="btn-secondary">
                Explore bracelets
              </Link>
            </div>

            <ul className="mx-auto mt-8 flex max-w-3xl flex-col items-start gap-4 sm:mt-10 sm:items-center">
              {guarantees.map((g) => (
                <li
                  key={g}
                  className="inline-flex items-center gap-3 text-left text-white/84 sm:text-center"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-brand-gold/35 bg-brand-gold/10">
                    <Check className="h-4 w-4 text-brand-gold" />
                  </span>
                  <span className="text-base leading-7">{g}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

export default function Hero() {
  noStore();
  const published = readStorefrontHero();
  if (!heroIsCustomized(published)) return <LockedHero />;
  return <PublishedHero hero={published} />;
}
