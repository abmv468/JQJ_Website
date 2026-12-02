/**
 * Per-URL lastmod for the XML sitemap.
 * Dates are content revisions, not one build-time stamp shared by every URL.
 * Pages edited in the 15 Nov 2026 preview share that date. Shipping, returns,
 * and privacy were not edited there and keep the commit date of their source.
 * Loyalty's canonical revision is 18 Nov 2026.
 */
const PREVIEW_REVISION = "2026-11-15T07:09:00.000Z";
/** Journal index and the four notes published on 15 Nov 2026. */
const JOURNAL_REVISION = "2026-11-15T12:03:00.000Z";
/** ENG-025 ready stamp, 27 Nov 2026 14:13 Asia/Shanghai. */
const JOURNAL_ENG_025_REVISION = "2026-11-27T06:13:00.000Z";
const LOYALTY_REVISION = "2026-11-18T01:07:00.000Z";
const SHOP_EXPERIENCES_REVISION = "2026-11-30T00:00:00.000Z";
const SUPPORT_REVISION = "2026-11-30T17:04:51.000Z";

const LAST_MODIFIED: Record<string, string> = {
  "/": PREVIEW_REVISION,
  "/women": SHOP_EXPERIENCES_REVISION,
  "/men": SHOP_EXPERIENCES_REVISION,
  "/shop": SHOP_EXPERIENCES_REVISION,
  "/new": PREVIEW_REVISION,
  "/bracelets": PREVIEW_REVISION,
  "/necklaces": PREVIEW_REVISION,
  "/story": PREVIEW_REVISION,
  "/measure": SUPPORT_REVISION,
  "/care": PREVIEW_REVISION,
  "/faqs": SUPPORT_REVISION,
  "/contact": PREVIEW_REVISION,
  "/help": SUPPORT_REVISION,
  "/policies": SUPPORT_REVISION,
  "/gift-packaging": SUPPORT_REVISION,
  "/track-order": SUPPORT_REVISION,
  "/refund-policy": SUPPORT_REVISION,
  "/repair": SUPPORT_REVISION,
  "/terms": PREVIEW_REVISION,
  "/shipping": "2026-11-10T06:35:58.000Z",
  "/returns": SUPPORT_REVISION,
  "/privacy": "2026-07-29T00:16:07.000Z",
  "/loyalty": LOYALTY_REVISION,
  "/journal": JOURNAL_REVISION,
  "/journal/how-to-clean-a-crystal": JOURNAL_REVISION,
  "/journal/moonstones-blue-sheen-and-labradorite": JOURNAL_REVISION,
  "/journal/jewellery-for-a-long-day-at-your-desk": JOURNAL_REVISION,
  "/journal/victorian-fascination-with-crystal-jewellery": JOURNAL_REVISION,
  "/journal/moonstone-and-the-folklore-of-the-moon": JOURNAL_ENG_025_REVISION,
};

export function routeLastModified(path: string): Date {
  return new Date(LAST_MODIFIED[path] ?? PREVIEW_REVISION);
}
