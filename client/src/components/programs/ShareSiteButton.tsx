"use client";

import { Share2 } from "lucide-react";
import { useState } from "react";
import { shareSite } from "@/lib/share";

export function ShareSiteButton() {
  const [shareLabel, setShareLabel] = useState("Share IDEATE & INNOVATE");

  return (
    <button
      type="button"
      onClick={async () => {
        const result = await shareSite();
        if (result === "copied") {
          setShareLabel("Message copied");
          setTimeout(() => setShareLabel("Share IDEATE & INNOVATE"), 2500);
        }
      }}
      className="ii-text-subtle inline-flex items-center gap-2 text-sm transition hover:text-[var(--ii-ink)]"
    >
      <Share2 className="h-4 w-4" />
      {shareLabel}
    </button>
  );
}
