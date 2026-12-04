export type SessionCookieOptions = {
  httpOnly: boolean;
  path: string;
  sameSite: "lax" | "none" | "strict";
  secure: boolean;
};

type HeaderSource =
  | Headers
  | Record<string, string | string[] | undefined>;

export type CookieRequestLike =
  | Request
  | {
      url?: string;
      protocol?: string;
      headers?: HeaderSource;
    };

function readHeader(headers: HeaderSource | undefined, name: string): string | undefined {
  if (!headers) return undefined;
  if (typeof (headers as Headers).get === "function") {
    return (headers as Headers).get(name) ?? undefined;
  }
  const record = headers as Record<string, string | string[] | undefined>;
  const raw = record[name] ?? record[name.toLowerCase()];
  return Array.isArray(raw) ? raw.join(",") : raw;
}

export function isSecureRequest(req: CookieRequestLike): boolean {
  const forwardedProto = readHeader(req.headers, "x-forwarded-proto");
  if (forwardedProto) {
    const protos = forwardedProto.split(",").map(proto => proto.trim().toLowerCase());
    if (protos.includes("https")) return true;
    if (protos.includes("http")) return false;
  }

  if ("url" in req && typeof req.url === "string") {
    try {
      return new URL(req.url).protocol === "https:";
    } catch {
      // fall through
    }
  }

  if ("protocol" in req && req.protocol === "https") {
    return true;
  }

  return false;
}

export function getSessionCookieOptions(req: CookieRequestLike): SessionCookieOptions {
  const secure = isSecureRequest(req);
  return {
    httpOnly: true,
    path: "/",
    // SameSite=None requires Secure in modern browsers; fall back to Lax on plain HTTP localhost.
    sameSite: secure ? "none" : "lax",
    secure,
  };
}
