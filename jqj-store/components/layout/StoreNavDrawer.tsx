"use client";

import { useEffect, useRef } from "react";
import { ChevronLeft, ChevronRight, User, X } from "lucide-react";
import Link from "@/components/ui/ExperienceLink";
import type { SupportedCurrency } from "@/lib/currency";

export type StoreNavLink = {
  label: string;
  href: string;
};

export type StoreNavMenuKey = "bracelets" | "necklaces";

export type StoreNavMenu = {
  label: string;
  card: {
    title: string;
    href: string;
  };
  columns: Array<{
    title: string;
    items: Array<{ label: string; href: string }>;
  }>;
};

type StoreNavDrawerProps = {
  open: boolean;
  links: readonly StoreNavLink[];
  menus: Record<StoreNavMenuKey, StoreNavMenu>;
  section: StoreNavMenuKey | null;
  signedIn: boolean;
  signOutError: string | null;
  currency: SupportedCurrency;
  supportedCurrencies: readonly SupportedCurrency[];
  journalCurrent: boolean;
  onClose: () => void;
  onOpenSection: (key: StoreNavMenuKey) => void;
  onBack: () => void;
  onNavigate: () => void;
  onCurrencyChange: (currency: SupportedCurrency) => void;
  onSignOut: () => void;
};

const ROW =
  "flex w-full items-center justify-between gap-4 border-b border-[#3e3e3e] py-5 text-left font-heading text-sm font-normal normal-case leading-normal tracking-[0.02em] text-white transition-colors duration-200 hover:bg-white/[0.04] motion-reduce:transition-none";

function drawerLabel(label: string): string {
  if (label === "Limited Edition") return "Limited edition";
  return label;
}

function menuKeyForHref(href: string): StoreNavMenuKey | null {
  if (href === "/bracelets" || href === "/necklaces") {
    return href.slice(1) as StoreNavMenuKey;
  }
  return null;
}

export default function StoreNavDrawer({
  open,
  links,
  menus,
  section,
  signedIn,
  signOutError,
  currency,
  supportedCurrencies,
  journalCurrent,
  onClose,
  onOpenSection,
  onBack,
  onNavigate,
  onCurrencyChange,
  onSignOut,
}: StoreNavDrawerProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const active = section ? menus[section] : null;

  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => {
      const panel = panelRef.current;
      if (!panel || panel.getClientRects().length === 0) return;
      if (section) backRef.current?.focus();
      else closeRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open, section]);

  useEffect(() => {
    if (!open) return;

    function focusable(panel: HTMLElement): HTMLElement[] {
      return [
        ...panel.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), select:not([disabled]), textarea:not([disabled]), input:not([disabled]):not([type="hidden"])',
        ),
      ].filter((node) => {
        if (node.tabIndex < 0) return false;
        return node.getClientRects().length > 0;
      });
    }

    function trapTab(event: KeyboardEvent) {
      if (event.key !== "Tab") return;
      const panel = panelRef.current;
      if (!panel || panel.getClientRects().length === 0) return;
      const items = focusable(panel);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const activeElement = document.activeElement;
      const inside =
        activeElement instanceof Node && panel.contains(activeElement);

      if (event.shiftKey) {
        if (!inside || activeElement === first) {
          event.preventDefault();
          last.focus();
        }
        return;
      }
      if (!inside || activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", trapTab);
    return () => document.removeEventListener("keydown", trapTab);
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[120] lg:hidden">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close menu"
        className="store-nav-overlay absolute inset-0 bg-black/55"
        onClick={onClose}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        className="store-nav-panel absolute inset-y-0 left-0 flex w-[min(92vw,25rem)] flex-col bg-[#1c1c1c] text-white"
      >
        <div className="px-3 pb-2 pt-4">
          <button
            ref={closeRef}
            type="button"
            aria-label="Close menu"
            className="inline-flex h-11 w-11 items-center justify-center text-white"
            onClick={onClose}
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.5} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5">
          <nav aria-label="Store">
            {active ? (
              <div>
                <button
                  ref={backRef}
                  type="button"
                  className={ROW}
                  onClick={onBack}
                >
                  <span className="inline-flex items-center gap-2">
                    <ChevronLeft
                      className="h-4 w-4"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                    {active.label}
                  </span>
                </button>
                <Link
                  href={active.card.href}
                  className={ROW}
                  onClick={onNavigate}
                >
                  {active.card.title}
                </Link>
                {active.columns.map((column) => (
                  <div key={column.title}>
                    <p className="pb-1 pt-6 font-heading text-xs font-normal tracking-[0.02em] text-white/45">
                      {column.title}
                    </p>
                    {column.items.map((item) => (
                      <Link
                        key={`${column.title}-${item.label}`}
                        href={item.href}
                        className={ROW}
                        onClick={onNavigate}
                      >
                        {item.label}
                      </Link>
                    ))}
                  </div>
                ))}
              </div>
            ) : (
              <div>
                {links.map((link) => {
                  const menuKey = menuKeyForHref(link.href);
                  const current = journalCurrent && link.href === "/journal";

                  if (!menuKey) {
                    return (
                      <Link
                        key={link.href}
                        href={link.href}
                        className={ROW}
                        aria-current={current ? "page" : undefined}
                        onClick={onNavigate}
                      >
                        <span
                          className={current ? "mobile-nav-current" : undefined}
                        >
                          {drawerLabel(link.label)}
                        </span>
                      </Link>
                    );
                  }

                  return (
                    <button
                      key={link.href}
                      type="button"
                      className={ROW}
                      onClick={() => onOpenSection(menuKey)}
                    >
                      <span>{drawerLabel(link.label)}</span>
                      <ChevronRight
                        className="h-4 w-4 text-white/70"
                        strokeWidth={1.5}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </nav>
        </div>

        <div className="mt-auto border-t border-[#3e3e3e] px-5 pb-6 pt-5">
          <div className="rounded-md border border-[#3e3e3e] px-4 py-3">
            <label
              htmlFor="mobile-currency"
              className="font-heading text-xs font-normal tracking-[0.02em] text-white/55"
            >
              Currency
            </label>
            <select
              id="mobile-currency"
              value={currency}
              onChange={(event) =>
                onCurrencyChange(event.target.value as SupportedCurrency)
              }
              className="mt-1 w-full bg-transparent font-heading text-sm text-white outline-none"
            >
              {supportedCurrencies.map((code) => (
                <option
                  key={code}
                  value={code}
                  className="bg-[#1c1c1c] text-white"
                >
                  {code}
                </option>
              ))}
            </select>
          </div>
          <Link
            href={signedIn ? "/account" : "/auth/login"}
            className="mt-4 flex items-center gap-3 py-2 font-heading text-sm font-normal tracking-[0.02em] text-white"
            onClick={onNavigate}
          >
            <User className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
            <span>{signedIn ? "Account" : "Login"}</span>
          </Link>
          {signedIn ? (
            <button
              type="button"
              className="py-2 text-left font-heading text-sm font-normal tracking-[0.02em] text-white/70"
              onClick={onSignOut}
            >
              Sign out
            </button>
          ) : null}
          {signOutError ? (
            <p className="pt-2 text-xs text-red-400">{signOutError}</p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
