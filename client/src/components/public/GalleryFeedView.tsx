"use client";

import {
  CalendarDays,
  ExternalLink,
  Filter,
  Images,
  Maximize2,
  Play,
  X,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import type { PublicGalleryFeedItem } from "@modules/media/service";
import type { CohortAdminDetail } from "@modules/cohorts/service";

export function GalleryFeedView() {
  const [cohortSlug, setCohortSlug] = useState("all");
  const [cohorts, setCohorts] = useState<CohortAdminDetail[]>([]);
  const [items, setItems] = useState<PublicGalleryFeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeItem, setActiveItem] = useState<PublicGalleryFeedItem | null>(null);

  const loadFeed = useCallback(async (slug: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/public/gallery?cohort=${encodeURIComponent(slug)}`);
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Could not load gallery feed.");
      }
      setItems(json.items || []);
    } catch (e: any) {
      toast.error(e?.message || "Failed to load gallery items.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetch("/api/admin/cohorts")
      .then(res => (res.ok ? res.json() : null))
      .then(json => {
        if (json?.cohorts) {
          setCohorts(json.cohorts);
        }
      })
      .catch(() => {});
    loadFeed(cohortSlug);
  }, [cohortSlug, loadFeed]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      {/* Header & Filter */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="ii-text-accent text-xs font-semibold uppercase tracking-[.18em]">
            Visual Archive &amp; Highlights
          </div>
          <h1 className="ii-heading font-display mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
            Central Gallery
          </h1>
          <p className="ii-text-muted mt-2 max-w-2xl text-sm leading-6">
            Explore curated photographs, videos, and standout moments across all Ideate &amp; Innovate cohorts.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Filter className="ii-text-subtle h-4 w-4 shrink-0" aria-hidden="true" />
          <select
            value={cohortSlug}
            onChange={e => setCohortSlug(e.target.value)}
            className="ii-input rounded-xl px-3.5 py-2 text-xs font-medium"
            aria-label="Filter gallery by cohort"
          >
            <option value="all">All Cohorts</option>
            {cohorts.map(c => (
              <option key={c.cohort.id} value={c.cohort.slug}>
                {c.cohort.title} ({c.cohort.editionLabel})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Gallery Grid */}
      {loading ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 mt-10">
          {[1, 2, 3, 4, 5, 6].map(i => (
            <div key={i} className="glass h-72 animate-pulse rounded-3xl" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="glass mt-12 rounded-3xl p-12 text-center">
          <Images className="ii-text-subtle mx-auto h-10 w-10" aria-hidden="true" />
          <h2 className="ii-heading font-display mt-4 text-lg font-semibold">
            No gallery highlights found
          </h2>
          <p className="ii-text-muted mt-1 text-xs">
            Check back soon for photos and videos from upcoming sessions and events.
          </p>
        </div>
      ) : (
        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {items.map(item => (
            <div
              key={item.id}
              onClick={() => setActiveItem(item)}
              className="glass group relative overflow-hidden rounded-3xl transition hover:scale-[1.01] cursor-pointer"
            >
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-[var(--ii-surface-subtle)]">
                {item.resourceType === "video" ? (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/40">
                    <Play className="h-12 w-12 text-white drop-shadow-md transition group-hover:scale-110" />
                  </div>
                ) : null}
                <Image
                  src={item.secureUrl}
                  alt={item.title || item.caption || "Cohort gallery highlight"}
                  fill
                  sizes="(max-width: 768px) 100vw, 33vw"
                  className="object-cover transition duration-500 group-hover:scale-105"
                  referrerPolicy="no-referrer"
                />
              </div>

              <div className="p-5">
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider">
                  <span className="ii-text-accent">{item.cohortTitle}</span>
                  {item.featuredNote && (
                    <span className="ii-status-success rounded-md border px-2 py-0.5 text-[10px]">
                      {item.featuredNote}
                    </span>
                  )}
                </div>
                {item.title && (
                  <h3 className="ii-heading font-display mt-2 text-base font-semibold">
                    {item.title}
                  </h3>
                )}
                {item.caption && (
                  <p className="ii-text-muted mt-1 text-xs line-clamp-2 leading-5">
                    {item.caption}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Lightbox Modal */}
      {activeItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Gallery Image Preview"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
          onClick={() => setActiveItem(null)}
        >
          <div
            className="glass relative max-h-[90vh] w-full max-w-4xl overflow-hidden rounded-3xl p-6"
            onClick={e => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setActiveItem(null)}
              className="ii-surface-subtle ii-border absolute right-4 top-4 z-10 rounded-full border p-2 transition hover:opacity-80"
              aria-label="Close preview"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl bg-black">
              <Image
                src={activeItem.secureUrl}
                alt={activeItem.title || "Gallery item preview"}
                fill
                className="object-contain"
                referrerPolicy="no-referrer"
              />
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="ii-text-accent text-xs font-semibold uppercase tracking-wider">
                  {activeItem.cohortTitle}
                </div>
                <h2 className="ii-heading font-display mt-1 text-xl font-semibold">
                  {activeItem.title || "Cohort Highlight"}
                </h2>
                {activeItem.caption && (
                  <p className="ii-text-muted mt-1 text-xs leading-6">
                    {activeItem.caption}
                  </p>
                )}
              </div>

              <Link
                href={
                  activeItem.cohortSlug === "1.0"
                    ? "/1.0"
                    : `/cohorts/${encodeURIComponent(activeItem.cohortSlug)}`
                }
                className="ii-btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold"
              >
                <span>View cohort</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
