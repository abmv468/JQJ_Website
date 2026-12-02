import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/require-admin";
import {
  publishHero,
  readStorefrontHero,
  saveHeroImage,
} from "@/lib/storefront/hero-file";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

export async function GET(req: Request) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  return NextResponse.json(
    { hero: readStorefrontHero() },
    { headers: noStore },
  );
}

export async function PUT(req: Request) {
  try {
    const authError = await requireAdmin(req);
    if (authError) return authError;

    const form = await req.formData();
    const headline = String(form.get("headline") ?? "");
    const ctaHref = String(form.get("ctaHref") ?? "");
    let imageUrl = String(form.get("imageUrl") ?? "");
    const file = form.get("image");
    if (file instanceof File && file.size > 0) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      imageUrl = saveHeroImage(bytes);
    }

    const hero = publishHero({ headline, ctaHref, imageUrl });
    return NextResponse.json({ hero }, { headers: noStore });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Could not publish the hero.";
    const status = message === "Admin auth is not configured" ? 500 : 400;
    return NextResponse.json({ error: message }, { status, headers: noStore });
  }
}
