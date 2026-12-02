import { experienceHref, parseShopEdit } from "@/lib/shop-experience";
import { sanitizeNextPath } from "@/lib/auth/sanitize-next-path";

export function authNextPath(params: URLSearchParams): string {
  return experienceHref(
    sanitizeNextPath(params.get("next")),
    parseShopEdit(params.get("experience")),
  );
}

export function authPathWithNext(path: string, nextPath: string): string {
  const next = sanitizeNextPath(nextPath);
  if (next === "/account") return path;

  const url = new URL(path, "https://example.invalid");
  url.searchParams.set("next", next);
  return `${url.pathname}${url.search}${url.hash}`;
}

/** Same redirect base the auth pages already used: site URL, otherwise the current origin. */
export function authRedirectUrl(
  path: string,
  origin: string,
  nextPath?: string,
): string {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  const base = siteUrl && siteUrl.length > 0 ? siteUrl : origin;
  return new URL(
    nextPath ? authPathWithNext(path, nextPath) : path,
    base,
  ).toString();
}
