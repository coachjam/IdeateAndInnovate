const BLOCKED_TAGS_WITH_CONTENT = [
  "script",
  "iframe",
  "frame",
  "frameset",
  "object",
  "embed",
  "applet",
  "form",
  "textarea",
  "select",
  "option",
  "svg",
  "math",
];

const BLOCKED_VOID_OR_META_TAGS = ["base", "meta", "link"];

const SAFE_URI_ATTRS = new Set(["href", "src", "action", "poster", "background", "xlink:href"]);

function decodeNumericAndBasicEntities(input: string): string {
  return input
    .replace(/&#(\d+);?/g, (_, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : "";
    })
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : "";
    })
    .replace(/&colon;/gi, ":")
    .replace(/&tab;/gi, "\t")
    .replace(/&newline;/gi, "\n");
}

export function isSafeEmailUri(raw: string): boolean {
  const normalized = decodeNumericAndBasicEntities(raw)
    .replace(/[\u0000-\u001f\u007f\s]+/g, "")
    .trim();

  if (!normalized) return false;
  if (normalized.startsWith("#") || normalized.startsWith("/")) return true;
  if (/^\{\{[a-zA-Z0-9_]+\}\}$/.test(normalized)) return true;

  const lower = normalized.toLowerCase();
  if (
    lower.startsWith("http://") ||
    lower.startsWith("https://") ||
    lower.startsWith("mailto:") ||
    lower.startsWith("tel:") ||
    lower.startsWith("cid:")
  ) {
    return true;
  }

  if (/^data:image\/(png|jpeg|jpg|gif|webp);base64,[a-z0-9+/=]+$/i.test(normalized)) {
    return true;
  }

  return false;
}

function sanitizeInlineStyle(styleValue: string): string {
  const cleaned = styleValue
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/expression\s*\([^)]*\)/gi, "")
    .replace(/-moz-binding\s*:[^;]+;?/gi, "")
    .replace(/@import[^;]+;?/gi, "")
    .replace(/behavior\s*:[^;]+;?/gi, "");

  return cleaned.replace(/url\s*\(\s*(['"]?)([\s\S]*?)\1\s*\)/gi, (full, _q, inner) => {
    return isSafeEmailUri(inner) ? full : "none";
  });
}

function sanitizeTagAttributes(tagName: string, rawAttrs: string): string {
  const attrPattern = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  const kept: string[] = [];
  let match: RegExpExecArray | null;

  while ((match = attrPattern.exec(rawAttrs)) !== null) {
    const attrName = match[1];
    const lowerName = attrName.toLowerCase();
    const rawVal = match[2] ?? match[3] ?? match[4];

    // Strip all inline event handlers and dangerous attributes
    if (
      lowerName.startsWith("on") ||
      lowerName === "srcdoc" ||
      lowerName === "formaction" ||
      lowerName === "xmlns"
    ) {
      continue;
    }

    if (rawVal === undefined) {
      kept.push(attrName);
      continue;
    }

    if (SAFE_URI_ATTRS.has(lowerName)) {
      if (!isSafeEmailUri(rawVal)) {
        continue;
      }
      kept.push(`${attrName}="${rawVal.replace(/"/g, "&quot;")}"`);
      continue;
    }

    if (lowerName === "style") {
      const safeStyle = sanitizeInlineStyle(rawVal);
      if (safeStyle.trim()) {
        kept.push(`style="${safeStyle.replace(/"/g, "&quot;")}"`);
      }
      continue;
    }

    kept.push(`${attrName}="${rawVal.replace(/"/g, "&quot;")}"`);
  }

  const suffix = kept.length ? ` ${kept.join(" ")}` : "";
  return `<${tagName}${suffix}>`;
}

/**
 * Server-side email HTML sanitizer.
 * Strips executable elements, event handlers, unsafe URI schemes (e.g. javascript:, data:text/html),
 * and CSS script expressions while preserving legitimate email tables, inline styles, and {{mergeTags}}.
 */
export function sanitizeEmailHtml(html: string): string {
  if (!html) return "";

  let out = html.replace(/<!--[\s\S]*?-->/g, "");

  for (const tag of BLOCKED_TAGS_WITH_CONTENT) {
    const paired = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}\\s*>`, "gi");
    const dangling = new RegExp(`<\\/?${tag}\\b[^>]*>`, "gi");
    out = out.replace(paired, "").replace(dangling, "");
  }

  for (const tag of BLOCKED_VOID_OR_META_TAGS) {
    const re = new RegExp(`<\\/?${tag}\\b[^>]*>`, "gi");
    out = out.replace(re, "");
  }

  out = out.replace(/<([a-zA-Z][a-zA-Z0-9:-]*)(\s+[^>]*?)?(\/?)>/g, (_full, tagName: string, attrs = "", selfClose: string) => {
    const lowerTag = tagName.toLowerCase();
    if (!attrs || !attrs.trim()) {
      return `<${lowerTag}${selfClose ? " /" : ""}>`;
    }
    const sanitized = sanitizeTagAttributes(lowerTag, attrs);
    if (selfClose) {
      return sanitized.slice(0, -1) + " />";
    }
    return sanitized;
  });

  return out;
}
