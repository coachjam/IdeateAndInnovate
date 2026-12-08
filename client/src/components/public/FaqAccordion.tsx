"use client";

import { ChevronDown, HelpCircle } from "lucide-react";
import { useState } from "react";

export type FaqAccordionItem = {
  id: string;
  question: string;
  answer: string;
  category?: string;
};

export function FaqAccordion({
  items,
  showCategory = false,
}: {
  items: FaqAccordionItem[];
  showCategory?: boolean;
}) {
  const [openId, setOpenId] = useState<string | null>(items[0]?.id ?? null);

  if (!items.length) {
    return null;
  }

  return (
    <div className="space-y-3">
      {items.map(item => {
        const isOpen = openId === item.id;
        return (
          <div key={item.id} className="glass rounded-2xl transition">
            <button
              type="button"
              onClick={() => setOpenId(current => (current === item.id ? null : item.id))}
              aria-expanded={isOpen}
              className="flex w-full items-start justify-between gap-4 px-5 py-4 text-left"
            >
              <div className="flex min-w-0 items-start gap-3">
                <HelpCircle
                  className="ii-text-accent mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  {showCategory && item.category && (
                    <div className="ii-text-subtle mb-1 text-[11px] font-semibold uppercase tracking-[.16em]">
                      {item.category}
                    </div>
                  )}
                  <span className="ii-heading font-display block text-base font-semibold leading-snug">
                    {item.question}
                  </span>
                </div>
              </div>
              <ChevronDown
                className={`ii-text-accent mt-1 h-4 w-4 shrink-0 transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
                aria-hidden="true"
              />
            </button>
            {isOpen && (
              <div className="ii-border ii-text-muted border-t px-5 py-4 text-sm leading-7">
                {item.answer}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
