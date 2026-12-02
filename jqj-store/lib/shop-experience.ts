export type ShopEdit = "women" | "men";

export function parseShopEdit(
  parameter: string | null | undefined,
): ShopEdit | null {
  return parameter === "women" || parameter === "men" ? parameter : null;
}

export function shopExperience(
  pathname: string,
  parameter: string | null,
): ShopEdit | null {
  if (pathname === "/women") return "women";
  if (pathname === "/men") return "men";
  if (pathname === "/") return null;
  return parseShopEdit(parameter);
}

export function experienceHref(
  href: string,
  experience: ShopEdit | null,
): string {
  if (!experience || !href.startsWith("/") || href.startsWith("//")) {
    return href;
  }

  const url = new URL(href, "https://example.invalid");
  if (
    url.pathname === "/" ||
    url.pathname === "/women" ||
    url.pathname === "/men"
  ) {
    return href;
  }

  url.searchParams.set("experience", experience);
  return `${url.pathname}${url.search}${url.hash}`;
}
