import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "./styles/base.css";
import "./styles/app.css";
import "./styles/landing.css";

import AppRouter from "./AppRouter";
import { WalletProvider } from "./wallet/WalletProvider";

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
