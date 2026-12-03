"use client";

/* eslint-disable @next/next/no-img-element -- previews include blob uploads and files written after build */

import { useEffect, useRef, useState } from "react";
import { clientImageRejection } from "@/lib/admin/media";
import {
  catalogStatus,
  catalogStatusLabel,
  filterCatalogProducts,
  tagsForStatus,
  type AdminCatalogProduct,
  type AdminCategory,
  type CatalogStatus,
  type CatalogVariant,
} from "@/lib/admin/catalog";
import { formatPrice } from "@/lib/utils";

type HeadersFn = (
  withJsonContentType?: boolean,
) => Promise<Record<string, string> | null>;

type VariantDraft = {
  key: string;
  persisted: boolean;
  size: string;
  material: string;
  sku: string;
  stock_count: string;
};

type ProductDraft = {
  id: string | null;
  name: string;
  description: string;
  price: string;
  category_id: string;
  stock_count: string;
  low_stock_threshold: string;
  sku: string;
  status: CatalogStatus;
  images: string[];
  tags: string[];
  variants: VariantDraft[];
};

let variantSeq = 0;

function nextKey() {
  variantSeq += 1;
  return `variant-${variantSeq}`;
}

export function draftOpenAction(input: {
  editing: boolean;
  currentId: string | null;
  nextId: string | null;
  modified: boolean;
}): "keep" | "confirm" | "replace" {
  if (input.editing && input.nextId && input.currentId === input.nextId) {
    return "keep";
  }
  if (input.editing && input.modified) return "confirm";
  return "replace";
}

export function productDraftIsModified(
  draft: ProductDraft,
  baseline: AdminCatalogProduct | null,
) {
  const reference = baseline ? draftFromProduct(baseline) : emptyDraft();
  return (
    JSON.stringify(comparableDraft(draft)) !==
    JSON.stringify(comparableDraft(reference))
  );
}

function comparableDraft(draft: ProductDraft) {
  return {
    name: draft.name,
    description: draft.description,
    price: draft.price,
    category_id: draft.category_id,
    stock_count: draft.stock_count,
    low_stock_threshold: draft.low_stock_threshold,
    sku: draft.sku,
    status: draft.status,
    images: draft.images,
    tags: draft.tags,
    variants: draft.variants.map((variant) => ({
      persisted: variant.persisted,
      size: variant.size,
      material: variant.material,
      sku: variant.sku,
      stock_count: variant.stock_count,
      key: variant.persisted ? variant.key : "",
    })),
  };
}

function variantsMatch(
  draft: VariantDraft[],
  existing: CatalogVariant[] | null | undefined,
) {
  const rows = existing ?? [];
  if (draft.length !== rows.length) return false;
  return draft.every((variant, index) => {
    const row = rows[index];
    return (
      variant.persisted &&
      variant.key === row.id &&
      variant.size === (row.size ?? "") &&
      variant.material === (row.material ?? "") &&
      variant.sku === row.sku &&
      Number(variant.stock_count) === Number(row.stock_count)
    );
  });
}

function emptyDraft(): ProductDraft {
  return {
    id: null,
    name: "",
    description: "",
    price: "",
    category_id: "",
    stock_count: "0",
    low_stock_threshold: "5",
    sku: "",
    status: "active",
    images: [],
    tags: [],
    variants: [],
  };
}

function draftFromProduct(product: AdminCatalogProduct): ProductDraft {
  return {
    id: product.id,
    name: product.name,
    description: product.description ?? "",
    price: String(product.price ?? ""),
    category_id: product.category_id ?? "",
    stock_count: String(product.stock_count ?? 0),
    low_stock_threshold: String(product.low_stock_threshold ?? 5),
    sku: product.sku ?? "",
    status: catalogStatus(product),
    images: [...(product.images ?? [])],
    tags: [...(product.tags ?? [])],
    variants: (product.product_variants ?? []).map((variant) => ({
      key: variant.id,
      persisted: true,
      size: variant.size ?? "",
      material: variant.material ?? "",
      sku: variant.sku,
      stock_count: String(variant.stock_count),
    })),
  };
}

async function readError(response: Response, fallback: string) {
  const payload = (await response.json().catch(() => ({}))) as {
    error?: unknown;
  };
  return typeof payload.error === "string" ? payload.error : fallback;
}

export default function ProductCatalog({
  products,
  categories,
  loading,
  getHeaders,
  onProducts,
  onToast,
  onDenied,
  onDirtyChange,
}: {
  products: AdminCatalogProduct[];
  categories: AdminCategory[];
  loading: boolean;
  getHeaders: HeadersFn;
  onProducts: (
    update:
      | AdminCatalogProduct[]
      | ((current: AdminCatalogProduct[]) => AdminCatalogProduct[]),
  ) => void;
  onToast: (tone: "ok" | "err", message: string) => void;
  onDenied: () => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [status, setStatus] = useState<CatalogStatus | "all">("all");
  const [draft, setDraft] = useState<ProductDraft | null>(null);
  const [baseline, setBaseline] = useState<AdminCatalogProduct | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminCatalogProduct | null>(
    null,
  );
  const [gallery, setGallery] = useState<AdminCatalogProduct | null>(null);
  const [statusSavingId, setStatusSavingId] = useState<string | null>(null);
  const [pendingDraft, setPendingDraft] = useState<
    ProductDraft | null | undefined
  >(undefined);

  useEffect(() => {
    const content = contentRef.current;
    const open = Boolean(deleteTarget || gallery || pendingDraft !== undefined);
    if (content) {
      if (open) content.setAttribute("inert", "");
      else content.removeAttribute("inert");
    }
    if (!open) return;
    const restore =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const dialog = dialogRef.current;
    const focusable = () =>
      Array.from(
        dialog?.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      ).filter((element) => !element.hasAttribute("disabled"));
    dialog?.querySelector<HTMLElement>("[data-dialog-initial]")?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        if (pendingDraft !== undefined) setPendingDraft(undefined);
        else {
          setDeleteTarget(null);
          setGallery(null);
        }
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusable();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      content?.removeAttribute("inert");
      restore?.focus();
    };
  }, [deleteTarget, gallery, pendingDraft]);

  const visible = filterCatalogProducts(products, { search, category, status });

  const draftToken = useRef(0);
  const contentRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  const onDirtyChangeRef = useRef(onDirtyChange);
  onDirtyChangeRef.current = onDirtyChange;

  useEffect(() => {
    onDirtyChange?.(draft !== null);
  }, [draft, onDirtyChange]);

  useEffect(() => {
    return () => onDirtyChangeRef.current?.(false);
  }, []);

  function openDraft(next: ProductDraft | null) {
    if (uploading || saving) return;
    const action = draftOpenAction({
      editing: draft !== null,
      currentId: draft?.id ?? null,
      nextId: next?.id ?? null,
      modified: draft ? productDraftIsModified(draft, baseline) : false,
    });
    if (action === "keep") return;
    if (action === "confirm") {
      setPendingDraft(next);
      return;
    }
    replaceDraft(next);
  }

  function replaceDraft(next: ProductDraft | null) {
    draftToken.current += 1;
    setFormError(null);
    if (next?.id) {
      const source = products.find((product) => product.id === next.id);
      setBaseline(source ? structuredClone(source) : null);
    } else {
      setBaseline(null);
    }
    setDraft(next);
  }

  function replaceProduct(product: AdminCatalogProduct) {
    onProducts((current) =>
      current.some((entry) => entry.id === product.id)
        ? current.map((entry) => (entry.id === product.id ? product : entry))
        : [product, ...current],
    );
  }

  async function uploadFiles(files: File[]) {
    if (!files.length || !draft) return;
    const token = draftToken.current;
    const draftId = draft.id;
    setUploading(true);
    try {
      const headers = await getHeaders();
      if (!headers) {
        onDenied();
        return;
      }
      const added: string[] = [];
      for (const file of files) {
        const rejection = clientImageRejection(file);
        if (rejection) {
          onToast("err", rejection);
          continue;
        }
        const body = new FormData();
        body.set("image", file);
        const response = await fetch("/api/admin/uploads", {
          method: "POST",
          headers,
          body,
        });
        if (response.status === 401 || response.status === 403) {
          onDenied();
          return;
        }
        if (!response.ok) {
          onToast(
            "err",
            await readError(response, "Could not upload the image."),
          );
          continue;
        }
        const payload = (await response.json()) as { url?: string };
        if (payload.url) added.push(payload.url);
      }
      if (added.length && token === draftToken.current) {
        setDraft((current) =>
          current && current.id === draftId
            ? { ...current, images: [...current.images, ...added] }
            : current,
        );
        onToast(
          "ok",
          added.length === 1
            ? "Image uploaded."
            : `${added.length} images uploaded.`,
        );
      }
    } catch {
      onToast("err", "Could not upload the image.");
    } finally {
      setUploading(false);
    }
  }

  function moveImage(from: number, to: number) {
    setDraft((current) => {
      if (!current) return current;
      if (to < 0 || to >= current.images.length) return current;
      const images = [...current.images];
      const [item] = images.splice(from, 1);
      images.splice(to, 0, item);
      return { ...current, images };
    });
  }

  async function saveDraft() {
    if (!draft || uploading) return;
    const name = draft.name.trim();
    const price = Number(draft.price);
    if (!name) {
      setFormError("Enter a product title.");
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      setFormError("Enter a valid price.");
      return;
    }
    const stock = Math.max(0, Number(draft.stock_count || 0));
    const original = baseline;
    const variants = draft.variants
      .map((variant) => {
        const saved = original?.product_variants?.find(
          (row) => row.id === variant.key,
        );
        const count = Number(variant.stock_count || 0);
        const next: {
          id?: string;
          size: string | null;
          material: string | null;
          sku: string;
          stock_count?: number;
          expected_stock_count?: number;
        } = {
          id: variant.persisted ? variant.key : undefined,
          size: variant.size || null,
          material: variant.material || null,
          sku: variant.sku.trim(),
        };
        if (!saved || count !== Number(saved.stock_count ?? 0)) {
          next.stock_count = count;
          if (saved) next.expected_stock_count = Number(saved.stock_count ?? 0);
        }
        return next;
      })
      .filter((variant) => variant.sku);

    const token = draftToken.current;
    setSaving(true);
    setFormError(null);
    try {
      const headers = await getHeaders(true);
      if (!headers) {
        onDenied();
        return;
      }
      const payload: Record<string, unknown> = {
        id: draft.id,
        name,
        description: draft.description,
        price,
        category_id: draft.category_id || null,
        images: draft.images,
      };
      if (!original || draft.status !== catalogStatus(original)) {
        payload.status = draft.status;
        payload.tags = tagsForStatus(
          original?.tags ?? draft.tags,
          draft.status,
        );
      }
      if (!original || draft.sku !== (original.sku ?? "")) {
        payload.sku = draft.sku;
      }
      if (!original || stock !== Number(original.stock_count ?? 0)) {
        payload.stock_count = stock;
        if (original) {
          payload.expected_stock_count = Number(original.stock_count ?? 0);
        }
      }
      if (
        !original ||
        Number(draft.low_stock_threshold || 5) !==
          Number(original.low_stock_threshold ?? 5)
      ) {
        payload.low_stock_threshold = Number(draft.low_stock_threshold || 5);
      }
      if (
        !original ||
        !variantsMatch(draft.variants, original.product_variants)
      ) {
        payload.variants = variants;
      }
      const response = await fetch("/api/admin/products", {
        method: draft.id ? "PUT" : "POST",
        headers,
        body: JSON.stringify(
          draft.id ? payload : { ...payload, id: undefined },
        ),
      });
      if (response.status === 401 || response.status === 403) {
        onDenied();
        return;
      }
      const body = (await response.json().catch(() => ({}))) as {
        error?: string;
        product?: AdminCatalogProduct;
      };
      if (!response.ok || !body.product) {
        const message = body.error || "Could not save the product.";
        setFormError(message);
        onToast("err", message);
        return;
      }
      replaceProduct(body.product);
      if (token === draftToken.current) setDraft(null);
      onToast("ok", draft.id ? "Product updated." : "Product created.");
    } catch {
      const message = "Could not save the product.";
      setFormError(message);
      onToast("err", message);
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(
    product: AdminCatalogProduct,
    next: CatalogStatus,
  ) {
    setStatusSavingId(product.id);
    try {
      const headers = await getHeaders(true);
      if (!headers) {
        onDenied();
        return;
      }
      const response = await fetch("/api/admin/products", {
        method: "PUT",
        headers,
        body: JSON.stringify({
          id: product.id,
          status: next,
        }),
      });
      if (response.status === 401 || response.status === 403) {
        onDenied();
        return;
      }
      const body = (await response.json().catch(() => ({}))) as {
        error?: string;
        product?: AdminCatalogProduct;
      };
      if (!response.ok || !body.product) {
        onToast("err", body.error || "Could not update the product status.");
        return;
      }
      replaceProduct(body.product);
      onToast(
        "ok",
        `${body.product.name} is now ${catalogStatusLabel(catalogStatus(body.product))}.`,
      );
    } catch {
      onToast("err", "Could not update the product status.");
    } finally {
      setStatusSavingId(null);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setSaving(true);
    try {
      const headers = await getHeaders();
      if (!headers) {
        onDenied();
        return;
      }
      const response = await fetch(
        `/api/admin/products?id=${encodeURIComponent(target.id)}`,
        { method: "DELETE", headers },
      );
      if (response.status === 401 || response.status === 403) {
        onDenied();
        return;
      }
      if (!response.ok) {
        onToast(
          "err",
          await readError(response, "Could not delete the product."),
        );
        return;
      }
      onProducts((current) =>
        current.filter((product) => product.id !== target.id),
      );
      if (draft?.id === target.id) setDraft(null);
      setDeleteTarget(null);
      onToast("ok", "Product deleted.");
    } catch {
      onToast("err", "Could not delete the product.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="stack">
      <div ref={contentRef} className="stack">
        <div className="catalog-toolbar">
          <label className="field">
            <span>Search</span>
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Product name"
            />
          </label>
          <label className="field">
            <span>Category</span>
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              <option value="all">All categories</option>
              {categories.map((entry) => (
                <option key={entry.id} value={entry.slug}>
                  {entry.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Status</span>
            <select
              value={status}
              onChange={(event) =>
                setStatus(event.target.value as CatalogStatus | "all")
              }
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="draft">Draft</option>
              <option value="out_of_stock">Out of Stock</option>
            </select>
          </label>
          <button
            type="button"
            className="btn-primary"
            onClick={() => openDraft(emptyDraft())}
            disabled={uploading || saving}
          >
            + Add New Product
          </button>
        </div>

        <div className="table-wrap">
          <table className="catalog-table">
            <thead>
              <tr>
                <th>Image</th>
                <th>Name</th>
                <th>Price</th>
                <th>Stock</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading && products.length === 0 ? (
                Array.from({ length: 4 }, (_, index) => (
                  <tr key={`skeleton-${index}`}>
                    <td colSpan={6}>
                      <div className="skeleton skeleton-line" />
                    </td>
                  </tr>
                ))
              ) : visible.length === 0 ? (
                <tr>
                  <td colSpan={6} className="empty">
                    No products match.
                  </td>
                </tr>
              ) : (
                visible.map((product) => {
                  const thumb = product.images?.[0];
                  const current = catalogStatus(product);
                  return (
                    <tr key={product.id}>
                      <td>
                        <button
                          type="button"
                          className="thumb-btn"
                          onClick={() => setGallery(product)}
                          aria-label={`View images for ${product.name}`}
                        >
                          {thumb ? (
                            <img src={thumb} alt="" />
                          ) : (
                            <span className="thumb-empty">No image</span>
                          )}
                        </button>
                      </td>
                      <td>
                        <p>{product.name}</p>
                        <p className="quiet">
                          {product.categories?.name ?? "\u2014"}
                        </p>
                      </td>
                      <td className="gold">
                        {formatPrice(Number(product.price))}
                      </td>
                      <td>{product.stock_count}</td>
                      <td>
                        <select
                          aria-label={`Status for ${product.name}`}
                          value={current}
                          disabled={statusSavingId === product.id}
                          onChange={(event) =>
                            void changeStatus(
                              product,
                              event.target.value as CatalogStatus,
                            )
                          }
                        >
                          <option value="active">Active</option>
                          <option value="draft">Draft</option>
                          <option value="out_of_stock">Out of Stock</option>
                        </select>
                      </td>
                      <td>
                        <div className="actions">
                          <button
                            type="button"
                            className="text-btn"
                            onClick={() => openDraft(draftFromProduct(product))}
                            disabled={uploading || saving}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="text-btn"
                            onClick={() => setDeleteTarget(product)}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {draft ? (
          <form
            className="panel stack"
            onSubmit={(event) => {
              event.preventDefault();
              void saveDraft();
            }}
          >
            <h2 className="section-label">
              {draft.id ? "Edit product" : "New product"}
            </h2>
            <div className="form-grid two">
              <label className="field">
                <span>Title</span>
                <input
                  value={draft.name}
                  onChange={(event) =>
                    setDraft({ ...draft, name: event.target.value })
                  }
                  required
                />
              </label>
              <label className="field">
                <span>Price</span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={draft.price}
                  onChange={(event) =>
                    setDraft({ ...draft, price: event.target.value })
                  }
                  required
                />
              </label>
              <label className="field field-span">
                <span>Description</span>
                <textarea
                  rows={4}
                  value={draft.description}
                  onChange={(event) =>
                    setDraft({ ...draft, description: event.target.value })
                  }
                />
              </label>
              <label className="field">
                <span>Category</span>
                <select
                  value={draft.category_id}
                  onChange={(event) =>
                    setDraft({ ...draft, category_id: event.target.value })
                  }
                >
                  <option value="">Uncategorized</option>
                  {categories.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Stock quantity</span>
                <input
                  type="number"
                  min={0}
                  value={draft.stock_count}
                  onChange={(event) =>
                    setDraft({ ...draft, stock_count: event.target.value })
                  }
                />
              </label>
              <label className="field">
                <span>Visibility status</span>
                <select
                  value={draft.status}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      status: event.target.value as CatalogStatus,
                    })
                  }
                >
                  <option value="active">Active</option>
                  <option value="draft">Draft</option>
                  <option value="out_of_stock">Out of Stock</option>
                </select>
              </label>
              <label className="field">
                <span>SKU</span>
                <input
                  value={draft.sku}
                  onChange={(event) =>
                    setDraft({ ...draft, sku: event.target.value })
                  }
                />
              </label>
            </div>

            <div>
              <h3 className="section-label">Images</h3>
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
                  void uploadFiles(Array.from(event.dataTransfer.files ?? []));
                }}
              >
                <p>Drop images to upload. JPG, PNG, or WebP. 5MB each.</p>
                <label className="text-btn file-btn">
                  Choose images
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    onChange={(event) => {
                      void uploadFiles(Array.from(event.target.files ?? []));
                      event.target.value = "";
                    }}
                  />
                </label>
              </div>
              {uploading ? (
                <div className="image-row" aria-busy="true">
                  <div className="skeleton thumb-skeleton" />
                  <div className="skeleton thumb-skeleton" />
                </div>
              ) : null}
              <ul className="image-row">
                {draft.images.map((image, index) => (
                  <li
                    key={`${image}-${index}`}
                    draggable
                    onDragStart={() => setDragIndex(index)}
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={() => {
                      if (dragIndex == null) return;
                      moveImage(dragIndex, index);
                      setDragIndex(null);
                    }}
                  >
                    <img src={image} alt="" />
                    {index === 0 ? (
                      <span className="primary-flag">Primary</span>
                    ) : null}
                    <div className="actions">
                      {index > 0 ? (
                        <button
                          type="button"
                          className="text-btn"
                          onClick={() => moveImage(index, 0)}
                        >
                          Set as primary
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="text-btn"
                        onClick={() => moveImage(index, index - 1)}
                        disabled={index === 0}
                      >
                        Earlier
                      </button>
                      <button
                        type="button"
                        className="text-btn"
                        onClick={() => moveImage(index, index + 1)}
                        disabled={index === draft.images.length - 1}
                      >
                        Later
                      </button>
                      <button
                        type="button"
                        className="text-btn"
                        onClick={() =>
                          setDraft({
                            ...draft,
                            images: draft.images.filter(
                              (_, imageIndex) => imageIndex !== index,
                            ),
                          })
                        }
                      >
                        Remove
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Size</th>
                    <th>Material</th>
                    <th>SKU</th>
                    <th>Stock</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {draft.variants.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="empty">
                        No variants.
                      </td>
                    </tr>
                  ) : (
                    draft.variants.map((variant, index) => (
                      <tr key={variant.key}>
                        <td>
                          <input
                            aria-label="Size"
                            value={variant.size}
                            onChange={(event) =>
                              setDraft({
                                ...draft,
                                variants: draft.variants.map(
                                  (entry, entryIndex) =>
                                    entryIndex === index
                                      ? { ...entry, size: event.target.value }
                                      : entry,
                                ),
                              })
                            }
                          />
                        </td>
                        <td>
                          <input
                            aria-label="Material"
                            value={variant.material}
                            onChange={(event) =>
                              setDraft({
                                ...draft,
                                variants: draft.variants.map(
                                  (entry, entryIndex) =>
                                    entryIndex === index
                                      ? {
                                          ...entry,
                                          material: event.target.value,
                                        }
                                      : entry,
                                ),
                              })
                            }
                          />
                        </td>
                        <td>
                          <input
                            aria-label="SKU"
                            value={variant.sku}
                            onChange={(event) =>
                              setDraft({
                                ...draft,
                                variants: draft.variants.map(
                                  (entry, entryIndex) =>
                                    entryIndex === index
                                      ? { ...entry, sku: event.target.value }
                                      : entry,
                                ),
                              })
                            }
                          />
                        </td>
                        <td>
                          <input
                            aria-label="Stock"
                            type="number"
                            min={0}
                            value={variant.stock_count}
                            onChange={(event) =>
                              setDraft({
                                ...draft,
                                variants: draft.variants.map(
                                  (entry, entryIndex) =>
                                    entryIndex === index
                                      ? {
                                          ...entry,
                                          stock_count: event.target.value,
                                        }
                                      : entry,
                                ),
                              })
                            }
                          />
                        </td>
                        <td>
                          <button
                            type="button"
                            className="text-btn"
                            onClick={() =>
                              setDraft({
                                ...draft,
                                variants: draft.variants.filter(
                                  (_, entryIndex) => entryIndex !== index,
                                ),
                              })
                            }
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <div className="actions">
              <button
                type="button"
                className="text-btn"
                onClick={() =>
                  setDraft({
                    ...draft,
                    variants: [
                      ...draft.variants,
                      {
                        key: nextKey(),
                        persisted: false,
                        size: "",
                        material: "",
                        sku: "",
                        stock_count: "0",
                      },
                    ],
                  })
                }
              >
                Add variant
              </button>
              <button
                type="submit"
                className="btn-primary"
                disabled={saving || uploading}
              >
                {saving ? "Saving" : "Save"}
              </button>
              <button
                type="button"
                className="text-btn"
                onClick={() => openDraft(null)}
                disabled={uploading || saving}
              >
                Cancel
              </button>
            </div>
            {formError ? <p className="field-error">{formError}</p> : null}
          </form>
        ) : null}
      </div>

      {pendingDraft !== undefined ? (
        <div className="modal-backdrop">
          <div
            ref={dialogRef}
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="discard-draft-title"
          >
            <h2 id="discard-draft-title" className="section-label">
              Unsaved product changes
            </h2>
            <p>Discard the product you are editing?</p>
            <div className="actions">
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  const next = pendingDraft;
                  setPendingDraft(undefined);
                  replaceDraft(next);
                }}
              >
                Discard
              </button>
              <button
                type="button"
                className="text-btn"
                onClick={() => setPendingDraft(undefined)}
                data-dialog-initial="true"
              >
                Keep editing
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {deleteTarget ? (
        <div className="modal-backdrop">
          <div
            ref={dialogRef}
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-product-title"
          >
            <h2 id="delete-product-title" className="section-label">
              Delete product
            </h2>
            <p>Delete {deleteTarget.name}? This removes it from the catalog.</p>
            <div className="actions">
              <button
                type="button"
                className="btn-primary"
                onClick={() => void confirmDelete()}
                disabled={saving}
              >
                {saving ? "Deleting" : "Delete"}
              </button>
              <button
                type="button"
                className="text-btn"
                onClick={() => setDeleteTarget(null)}
                data-dialog-initial="true"
              >
                Keep
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {gallery ? (
        <div className="modal-backdrop" onClick={() => setGallery(null)}>
          <div
            ref={dialogRef}
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="gallery-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="view-head">
              <h2 id="gallery-title" className="section-label">
                {gallery.name}
              </h2>
              <button
                type="button"
                className="text-btn"
                data-dialog-initial="true"
                onClick={() => setGallery(null)}
              >
                Close
              </button>
            </div>
            {(gallery.images ?? []).length === 0 ? (
              <p className="quiet">No images yet.</p>
            ) : (
              <div className="gallery-grid">
                {(gallery.images ?? []).map((image, index) => (
                  <figure key={`${image}-${index}`}>
                    <img src={image} alt={`${gallery.name} ${index + 1}`} />
                    {index === 0 ? <figcaption>Primary</figcaption> : null}
                  </figure>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
