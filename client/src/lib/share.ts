/** Share the site via the native share sheet, falling back to copying the message. */
export async function shareSite(): Promise<"shared" | "copied" | "failed"> {
  const url = window.location.origin;
  const text = "IDEATE & INNOVATE — organised by Aurelith. Cohorts, webinars and workshops for students and young creatives.";
  try {
    if (navigator.share) { await navigator.share({ title: "IDEATE & INNOVATE", text, url }); return "shared"; }
    await navigator.clipboard.writeText(`${text}\n${url}`); return "copied";
  } catch (e: any) { return e?.name === "AbortError" ? "failed" : "failed"; }
}
