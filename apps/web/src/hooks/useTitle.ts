import { useEffect } from "react";

/** The browser tab's name for a page. */
export function useTitle(name: string): void {
  useEffect(() => {
    document.title = `${name} · SpendGuard`;
    return () => {
      document.title = "SpendGuard";
    };
  }, [name]);
}
