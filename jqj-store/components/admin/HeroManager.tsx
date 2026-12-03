"use client";

/* eslint-disable @next/next/no-img-element -- previews include blob uploads and files written after build */

import { useEffect, useRef, useState } from "react";
import { clientImageRejection } from "@/lib/admin/media";
import {
  DEFAULT_HERO,
  validateHeroDestination,
  validateHeroHeadline,
  type HeroContent,
} from "@/lib/storefront/hero-content";

type HeadersFn = (
  withJsonContentType?: boolean,
) => Promise<Record<string, string> | null>;

function formatUpdated(value: string | null) {
  if (!value) return "Not published yet";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not published yet";
  return date.toLocaleString();
}

async function readError(response: Response, fallback: string) {
  const payload = (await response.json().catch(() => ({}))) as {
    error?: unknown;
  };
  return typeof payload.error === "string" ? payload.error : fallback;
}

export default function HeroManager({
  getHeaders,
  onToast,
  onDenied,
  onDirtyChange,
}: {
  getHeaders: HeadersFn;
  onToast: (tone: "ok" | "err", message: string) => void;
  onDenied: () => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const [hero, setHero] = useState<HeroContent | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [headline, setHeadline] = useState(DEFAULT_HERO.headline);
  const [ctaHref, setCtaHref] = useState(DEFAULT_HERO.ctaHref);
  const [imageUrl, setImageUrl] = useState(DEFAULT_HERO.imageUrl);
  const [previewUrl, setPreviewUrl] = useState(DEFAULT_HERO.imageUrl);
  const [file, setFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);

  const onDirtyChangeRef = useRef(onDirtyChange);
  onDirtyChangeRef.current = onDirtyChange;

  useEffect(() => {
    onDirtyChange?.(editing);
  }, [editing, onDirtyChange]);

  useEffect(() => {
    return () => onDirtyChangeRef.current?.(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const headers = await getHeaders();
        if (!headers) {
          onDenied();
          return;
        }
        const response = await fetch("/api/admin/hero", { headers });
        if (response.status === 401 || response.status === 403) {
          onDenied();
          return;
        }
        if (!response.ok) {
          if (!cancelled) {
            onToast(
              "err",
              await readError(response, "Could not load the hero."),
            );
          }
          return;
        }
        const payload = (await response.json()) as { hero?: HeroContent };
        if (!cancelled && payload.hero) setHero(payload.hero);
      } catch {
        if (!cancelled) onToast("err", "Could not load the hero.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [getHeaders, onDenied, onToast]);

  useEffect(() => {
    return () => {
      if (previewUrl.startsWith("blob:")) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function openEditor() {
    if (loading || publishing || !hero || editing) return;
    const current = hero;
    setHeadline(current.headline);
    setCtaHref(current.ctaHref);
    setImageUrl(current.imageUrl);
    setPreviewUrl(current.imageUrl);
    setFile(null);
    setFieldError(null);
    setEditing(true);
  }

  function chooseFile(next: File | null) {
    if (!next) return;
    const rejection = clientImageRejection(next);
    if (rejection) {
      setFieldError(rejection);
      onToast("err", rejection);
      return;
    }
    if (previewUrl.startsWith("blob:")) URL.revokeObjectURL(previewUrl);
    setFile(next);
    setPreviewUrl(URL.createObjectURL(next));
    setFieldError(null);
  }

  async function publish() {
    const headlineError = validateHeroHeadline(headline);
    const hrefError = validateHeroDestination(ctaHref);
    const error = headlineError || hrefError;
    if (error) {
      setFieldError(error);
      onToast("err", error);
      return;
    }

    setPublishing(true);
    setFieldError(null);
    try {
      const headers = await getHeaders();
      if (!headers) {
        onDenied();
        return;
      }
      const body = new FormData();
      body.set("headline", headline.trim());
      body.set("ctaHref", ctaHref.trim());
      body.set("imageUrl", imageUrl);
      if (file) body.set("image", file);
      const response = await fetch("/api/admin/hero", {
        method: "PUT",
        headers,
        body,
      });
      if (response.status === 401 || response.status === 403) {
        onDenied();
        return;
      }
      if (!response.ok) {
        const message = await readError(
          response,
          "Could not publish the hero.",
        );
        setFieldError(message);
        onToast("err", message);
        return;
      }
      const payload = (await response.json()) as { hero: HeroContent };
      setHero(payload.hero);
      setImageUrl(payload.hero.imageUrl);
      setPreviewUrl(payload.hero.imageUrl);
      setFile(null);
      setEditing(false);
      onToast("ok", "Hero published to the storefront.");
    } catch {
      const message = "Could not publish the hero.";
      setFieldError(message);
      onToast("err", message);
    } finally {
      setPublishing(false);
    }
  }

  const shown = editing
    ? {
        imageUrl: previewUrl,
        headline: headline.trim() || "Headline",
        ctaHref: ctaHref.trim() || "/",
        updatedAt: hero?.updatedAt ?? null,
      }
    : (hero ?? DEFAULT_HERO);

  return (
    <div className="stack">
      <div className="view-actions">
        <button
          type="button"
          className="btn-primary"
          onClick={openEditor}
          disabled={loading || publishing || !hero || editing}
        >
          Update Hero
        </button>
      </div>

      {!loading && !hero ? (
        <p className="field-error">The hero could not be loaded.</p>
      ) : null}

      {loading ? (
        <div className="hero-layout" aria-busy="true">
          <div className="skeleton hero-skeleton" />
          <div className="panel stack">
            <div className="skeleton skeleton-label" />
            <div className="skeleton skeleton-line" />
            <div className="skeleton skeleton-line" />
          </div>
        </div>
      ) : hero ? (
        <div className="hero-layout">
          <article className="hero-preview">
            <img src={shown.imageUrl} alt="" />
            <div className="hero-preview-copy">
              <p className="section-label">Live preview</p>
              <h2 className="hero-headline">{shown.headline}</h2>
              <p className="quiet">Button link {shown.ctaHref}</p>
            </div>
          </article>
          <div className="panel stack">
            <h2 className="section-label">Active hero</h2>
            <dl className="fact-list">
              <div className="fact">
                <dt>Headline</dt>
                <dd>{hero?.headline}</dd>
              </div>
              <div className="fact">
                <dt>Destination</dt>
                <dd>{hero?.ctaHref}</dd>
              </div>
              <div className="fact">
                <dt>Last updated</dt>
                <dd>{formatUpdated(hero?.updatedAt ?? null)}</dd>
              </div>
            </dl>
            <p className="note">
              Publishing replaces the homepage hero in this preview immediately.
            </p>
          </div>
        </div>
      ) : null}

      {editing ? (
        <div className="panel stack">
          <h2 className="section-label">Edit hero</h2>
          <div
            className={`dropzone${dragOver ? " is-over" : ""}`}
            onDragOver={(event) => {
              event.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragOver(false);
              chooseFile(event.dataTransfer.files?.[0] ?? null);
            }}
          >
            <p>Drop a JPG, PNG, or WebP image, up to 5MB.</p>
            <label className="text-btn file-btn">
              Choose image
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) => {
                  chooseFile(event.target.files?.[0] ?? null);
                  event.target.value = "";
                }}
              />
            </label>
          </div>
          {publishing ? <div className="skeleton skeleton-line" /> : null}
          <div className="form-grid two">
            <label className="field">
              <span>Headline</span>
              <input
                value={headline}
                maxLength={120}
                onChange={(event) => setHeadline(event.target.value)}
              />
            </label>
            <label className="field">
              <span>Destination URL</span>
              <input
                value={ctaHref}
                onChange={(event) => setCtaHref(event.target.value)}
                placeholder="/new"
              />
            </label>
          </div>
          {fieldError ? <p className="field-error">{fieldError}</p> : null}
          <div className="actions">
            <button
              type="button"
              className="btn-primary"
              onClick={() => void publish()}
              disabled={publishing}
            >
              {publishing ? "Publishing" : "Publish"}
            </button>
            <button
              type="button"
              className="text-btn"
              onClick={() => setEditing(false)}
              disabled={publishing}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
