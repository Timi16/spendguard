import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "./styles/base.css";
import "./styles/app.css";
import "./styles/landing.css";

import AppRouter from "./AppRouter";
import { WalletProvider } from "./wallet/WalletProvider";

// A page left open across a deploy can ask for code that no longer exists.
// Reload once to get the new version.
window.addEventListener("vite:preloadError", (event) => {
  try {
    const last = Number(sessionStorage.getItem("spendguard.reloaded") ?? 0);
    if (Date.now() - last < 30_000) return;
    sessionStorage.setItem("spendguard.reloaded", String(Date.now()));
  } catch {
    return;
  }
  event.preventDefault();
  window.location.reload();
});

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 2, refetchOnWindowFocus: true } },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <WalletProvider>
        <AppRouter />
      </WalletProvider>
    </QueryClientProvider>
  </StrictMode>,
);
