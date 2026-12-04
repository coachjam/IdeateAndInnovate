"use client";

import NextLink from "next/link";
import { useParams as useNextParams, usePathname, useRouter } from "next/navigation";
import { useCallback, useMemo, type ComponentProps } from "react";

export type LinkProps = ComponentProps<typeof NextLink>;

export function Link({ href, ...props }: LinkProps) {
  return <NextLink href={href} {...props} />;
}

export function useLocation(): [string, (to: string, options?: { replace?: boolean }) => void] {
  const pathname = usePathname() || "/";
  const router = useRouter();

  const setLocation = useCallback(
    (to: string, options?: { replace?: boolean }) => {
      if (options?.replace) {
        router.replace(to);
      } else {
        router.push(to);
      }
    },
    [router],
  );

  return [pathname, setLocation];
}

export function useParams<T extends Record<string, string | string[] | undefined> = Record<string, string>>(): T {
  return useNextParams() as unknown as T;
}

export function useRoute<T extends Record<string, string> = Record<string, string>>(
  pattern: string,
): readonly [boolean, T | null] {
  const pathname = usePathname() || "/";

  return useMemo(() => {
    const cleanPattern = pattern.replace(/\/+$/, "") || "/";
    const cleanPath = pathname.replace(/\/+$/, "") || "/";

    if (cleanPattern === cleanPath && !cleanPattern.includes(":")) {
      return [true, {} as T] as const;
    }

    const patternParts = cleanPattern.split("/").filter(Boolean);
    const pathParts = cleanPath.split("/").filter(Boolean);

    if (patternParts.length !== pathParts.length) {
      return [false, null] as const;
    }

    const params: Record<string, string> = {};
    for (let i = 0; i < patternParts.length; i++) {
      const patSeg = patternParts[i];
      const pathSeg = pathParts[i];
      if (patSeg.startsWith(":")) {
        params[patSeg.slice(1)] = decodeURIComponent(pathSeg);
      } else if (patSeg !== pathSeg) {
        return [false, null] as const;
      }
    }

    return [true, params as T] as const;
  }, [pattern, pathname]);
}
