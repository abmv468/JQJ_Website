import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { validateImageUpload } from "@/lib/admin/media";
import {
  DEFAULT_HERO,
  normalizeHeroDraft,
  type HeroContent,
} from "@/lib/storefront/hero-content";

export type HeroPaths = {
  dataFile: string;
  heroUploadDir: string;
  productUploadDir: string;
};

export function heroPaths(root = process.cwd()): HeroPaths {
  return {
    dataFile: path.join(root, "data", "storefront-hero.json"),
    heroUploadDir: path.join(root, "public", "uploads", "hero"),
    productUploadDir: path.join(root, "public", "uploads", "products"),
  };
}

export function readStorefrontHero(
  paths: HeroPaths = heroPaths(),
): HeroContent {
  try {
    if (!existsSync(paths.dataFile)) return { ...DEFAULT_HERO };
    const parsed = JSON.parse(readFileSync(paths.dataFile, "utf8")) as {
      headline?: unknown;
      ctaHref?: unknown;
      imageUrl?: unknown;
      updatedAt?: unknown;
    };
    const normalized = normalizeHeroDraft({
      headline: typeof parsed.headline === "string" ? parsed.headline : "",
      ctaHref: typeof parsed.ctaHref === "string" ? parsed.ctaHref : "",
      imageUrl: typeof parsed.imageUrl === "string" ? parsed.imageUrl : "",
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : null,
    });
    if (!normalized.ok) return { ...DEFAULT_HERO };
    return normalized.hero;
  } catch {
    return { ...DEFAULT_HERO };
  }
}

export function publishHero(
  input: { headline: string; ctaHref: string; imageUrl: string },
  paths: HeroPaths = heroPaths(),
): HeroContent {
  const normalized = normalizeHeroDraft({
    ...input,
    updatedAt: new Date().toISOString(),
  });
  if (!normalized.ok) throw new Error(normalized.error);
  mkdirSync(path.dirname(paths.dataFile), { recursive: true });
  writeFileSync(
    paths.dataFile,
    `${JSON.stringify(normalized.hero, null, 2)}\n`,
  );
  return normalized.hero;
}

function writeUpload(
  bytes: Uint8Array,
  directory: string,
  publicPrefix: string,
): string {
  const checked = validateImageUpload(bytes);
  if (!checked.ok) throw new Error(checked.error);
  mkdirSync(directory, { recursive: true });
  const name = `${Date.now()}-${randomBytes(4).toString("hex")}.${checked.ext}`;
  const filePath = path.resolve(directory, name);
  const root = path.resolve(directory);
  if (!filePath.startsWith(`${root}${path.sep}`)) {
    throw new Error("Invalid image path.");
  }
  writeFileSync(filePath, bytes);
  return `${publicPrefix}/${name}`;
}

export function saveHeroImage(
  bytes: Uint8Array,
  paths: HeroPaths = heroPaths(),
): string {
  return writeUpload(bytes, paths.heroUploadDir, "/uploads/hero");
}

export function saveProductImage(
  bytes: Uint8Array,
  paths: HeroPaths = heroPaths(),
): string {
  return writeUpload(bytes, paths.productUploadDir, "/uploads/products");
}
