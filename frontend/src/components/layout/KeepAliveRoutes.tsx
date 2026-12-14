"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";

const PageActiveContext = createContext(true);

export function usePageActive(): boolean {
  return useContext(PageActiveContext);
}

interface KeepAliveRoutesProps {
  children: ReactNode;
}

export function KeepAliveRoutes({ children }: KeepAliveRoutesProps) {
  const pathname = usePathname();
  const [cachedPages, setCachedPages] = useState<Map<string, ReactNode>>(
    () => new Map([[pathname, children]])
  );

  useEffect(() => {
    // Keep the latest route tree in the cache while Next changes the active route.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCachedPages((pages) => {
      if (pages.get(pathname) === children) return pages;
      const updatedPages = new Map(pages);
      updatedPages.set(pathname, children);
      return updatedPages;
    });
  }, [children, pathname]);

  const pages = new Map(cachedPages);
  if (!pages.has(pathname)) {
    pages.set(pathname, children);
  }

  return (
    <>
      {Array.from(pages, ([pagePath, page]) => {
        const active = pagePath === pathname;
        return (
          <PageActiveContext.Provider key={pagePath} value={active}>
            <div hidden={!active} aria-hidden={!active}>
              {active ? children : page}
            </div>
          </PageActiveContext.Provider>
        );
      })}
    </>
  );
}
