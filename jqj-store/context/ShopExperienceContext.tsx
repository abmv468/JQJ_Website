"use client";

import {
  createContext,
  Suspense,
  useContext,
  useEffect,
  useState,
} from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { shopExperience, type ShopEdit } from "@/lib/shop-experience";

const ShopExperienceContext = createContext<ShopEdit | null>(null);

function ExperienceQueryReader({
  onChange,
}: {
  onChange: (value: string | null) => void;
}) {
  const searchParams = useSearchParams();
  const value = searchParams.get("experience");

  useEffect(() => {
    onChange(value);
  }, [onChange, value]);

  return null;
}

export function ShopExperienceProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [parameter, setParameter] = useState<string | null>(null);
  const experience = shopExperience(pathname, parameter);
  const isShoppingSurface =
    pathname === "/women" ||
    pathname === "/men" ||
    pathname === "/new" ||
    pathname === "/shop" ||
    pathname === "/bracelets" ||
    pathname === "/necklaces" ||
    pathname.startsWith("/products/");

  return (
    <ShopExperienceContext.Provider value={experience}>
      <Suspense fallback={null}>
        <ExperienceQueryReader onChange={setParameter} />
      </Suspense>
      <div
        data-experience={experience ?? "all"}
        data-shopping-surface={isShoppingSurface ? "true" : "false"}
      >
        {children}
      </div>
    </ShopExperienceContext.Provider>
  );
}

export function useShopExperience() {
  return useContext(ShopExperienceContext);
}
