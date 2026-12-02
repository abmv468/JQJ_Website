import Image from "next/image";
import ExperienceLink from "@/components/ui/ExperienceLink";
import ProductCard from "@/components/product/ProductCard";
import { getProposedShopEditProducts } from "@/data/proposed-shop-edits";
import type { ShopEdit } from "@/lib/shop-experience";

export default function ShopEditLanding({ edit }: { edit: ShopEdit }) {
  const women = edit === "women";
  const selectedProducts = getProposedShopEditProducts(edit);

  return (
    <div
      className={
        women
          ? "bg-[#f3f5f3] pb-16 text-[#203532]"
          : "bg-brand-bg pb-16 text-white"
      }
    >
      <section className="container-site pt-8">
        <div className="grid overflow-hidden lg:grid-cols-2">
          <div
            className={`flex min-h-[25rem] flex-col justify-center px-6 py-12 sm:px-12 ${
              women ? "bg-[#e6ece9]" : "bg-[#172824]"
            }`}
          >
            <p className="font-heading text-xs uppercase tracking-wider2">
              Jewellery Quintessential
            </p>
            <h1 className="mt-5 font-heading text-4xl font-light sm:text-5xl">
              {women ? "Jewellery for Women" : "Jewellery for Men"}
            </h1>
            <p className="mt-5 max-w-md text-base leading-7">
              Natural stones and considered details, designed to be worn your
              way.
            </p>
            <ExperienceLink
              href="/bracelets"
              className={`mt-8 inline-flex w-fit border px-6 py-3 font-heading text-xs uppercase tracking-wider2 ${
                women
                  ? "border-[#203532] bg-[#203532] text-white"
                  : "border-brand-gold bg-brand-gold text-black"
              }`}
            >
              Explore bracelets
            </ExperienceLink>
          </div>
          <div className="relative min-h-[24rem]">
            <Image
              src={
                women ? "/products/hero-image.jpg" : "/products/lifestyle.webp"
              }
              alt={
                women
                  ? "Model wearing a natural stone bracelet"
                  : "Black beaded necklace with gold-tone spacers"
              }
              fill
              priority
              sizes="(max-width: 1023px) 100vw, 50vw"
              className="object-cover"
            />
          </div>
        </div>
      </section>

      <section className="container-site pt-16">
        <h2 className="font-heading text-3xl font-light">Pieces to discover</h2>
        <div className="mt-8 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {selectedProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>
    </div>
  );
}
