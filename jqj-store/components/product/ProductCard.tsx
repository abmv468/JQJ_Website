"use client";

import Image from "next/image";
import Link from "@/components/ui/ExperienceLink";
import { ArrowUpRight } from "lucide-react";
import type { Product } from "@/data/products";
import { getStockState } from "@/lib/product-stock";
import { useCurrency } from "@/context/CurrencyContext";
import CatalogImage from "./CatalogImage";

const tagLabels: Record<string, string> = {
  new: "New",
  limited: "Limited",
  restocked: "Restocked",
  sale: "Sale",
};

export default function ProductCard({
  product,
  sizes = "(max-width: 767px) 50vw, 25vw",
  priority = false,
}: {
  product: Product;
  sizes?: string;
  priority?: boolean;
}) {
  const { formatFromUsd } = useCurrency();
  const primaryTag = product.tags[0];
  const hoverImage = product.hoverImage;
  const stock = getStockState({
    stockCount: product.stockCount,
    inStock: product.inStock,
    lowStockThreshold: product.lowStockThreshold,
    variants:
      product.variants?.map((variant) => ({
        ...variant,
        stockCount: variant.stockCount,
      })) ?? [],
  });

  return (
    <Link href={`/products/${product.slug}`} className="group block h-full">
      <article className="flex h-full flex-col rounded-[1.6rem] border border-white/10 bg-white/[0.03] p-3 text-left transition-[transform,border-color,background-color] duration-200 hover:-translate-y-1 hover:border-white/18 hover:bg-white/[0.05] women:border-[#c5d0ca] women:bg-white women:hover:border-[#82988d] women:hover:bg-white">
        <div className="relative aspect-[0.94] overflow-hidden rounded-[1.2rem] bg-brand-card">
          {primaryTag && (
            <span
              className="absolute left-3 top-3 z-10 rounded-full border border-white/12 bg-black/50 px-2.5 py-1 text-[9px] uppercase text-white text-white/82 backdrop-blur-md"
              style={{ letterSpacing: "0.18em" }}
            >
              {tagLabels[primaryTag] ?? primaryTag}
            </span>
          )}
          {!stock.inStock ? (
            <span
              className="absolute right-3 top-3 z-10 rounded-full border border-red-500/45 bg-black/58 px-2.5 py-1 text-[9px] uppercase text-red-200 backdrop-blur-md"
              style={{ letterSpacing: "0.18em" }}
            >
              Out of stock
            </span>
          ) : stock.isLowStock ? (
            <span
              className="absolute right-3 top-3 z-10 rounded-full border border-brand-gold/45 bg-black/58 px-2.5 py-1 text-[9px] uppercase text-brand-gold backdrop-blur-md"
              style={{ letterSpacing: "0.18em" }}
            >
              Low stock
            </span>
          ) : null}
          <CatalogImage
            src={product.images[0]}
            alt={product.name}
            fill
            priority={priority}
            sizes={sizes}
            className={`rounded-[1.2rem] object-cover transition-[transform,opacity] duration-500 ${hoverImage ? "group-hover:scale-[1.04] group-hover:opacity-0" : "group-hover:scale-[1.04]"}`}
          />
          {hoverImage ? (
            <Image
              src={hoverImage}
              alt={`${product.name} hover view`}
              fill
              sizes={sizes}
              className="rounded-[1.2rem] object-cover opacity-0 transition-[transform,opacity] duration-500 group-hover:scale-[1.04] group-hover:opacity-100"
            />
          ) : null}
          <div className="absolute inset-0 bg-gradient-to-b from-black/5 via-transparent to-black/72" />
          <div className="absolute bottom-3 left-3 rounded-full border border-white/10 bg-black/42 px-3 py-1 text-[10px] uppercase text-white text-white/76 backdrop-blur-md">
            {product.stone}
          </div>
        </div>

        <div className="flex flex-1 flex-col px-1 pb-1 pt-4">
          <div className="flex items-center justify-end">
            <ArrowUpRight className="h-4 w-4 text-white/42 transition-colors duration-200 group-hover:text-white women:text-[#536760] women:group-hover:text-[#203532]" />
          </div>

          <h3 className="mt-4 text-sm leading-6 text-white/92 transition-colors duration-200 group-hover:text-white women:text-[#203532] women:group-hover:text-[#203532]">
            {product.name}
          </h3>

          <div className="mt-auto pt-4">
            <div className="flex items-end justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {product.compareAtPrice && (
                  <span className="text-xs text-brand-muted line-through women:text-[#5d6e65]">
                    {formatFromUsd(product.compareAtPrice)}
                  </span>
                )}
                <span className="text-base text-brand-gold women:text-[#203532]">
                  {formatFromUsd(product.price)}
                </span>
              </div>
              <span
                className="text-[10px] uppercase text-white/58 women:text-[#536760]"
                style={{ letterSpacing: "0.18em" }}
              >
                {product.category}
              </span>
            </div>
          </div>
        </div>
      </article>
    </Link>
  );
}
