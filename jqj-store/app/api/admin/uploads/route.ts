import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/require-admin";
import { saveProductImage } from "@/lib/storefront/hero-file";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

export async function POST(req: Request) {
  try {
    const authError = await requireAdmin(req);
    if (authError) return authError;

    const form = await req.formData();
    const file = form.get("image");
    if (!(file instanceof File) || file.size <= 0) {
      return NextResponse.json(
        { error: "Choose an image." },
        { status: 400, headers: noStore },
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const url = saveProductImage(bytes);
    return NextResponse.json({ url }, { headers: noStore });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Could not upload the image.",
      },
      { status: 400, headers: noStore },
    );
  }
}
