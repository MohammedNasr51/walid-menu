import React from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { App } from "./App";
import { MenuErrorBoundary } from "./components/MenuErrorBoundary";
import { isStandalonePwa, registerOfflineServiceWorker } from "./pwa";
import "./styles.css";

if (typeof document !== "undefined") {
  if (import.meta.env.PROD) {
    registerOfflineServiceWorker();
  }
  if (isStandalonePwa()) {
    document.documentElement.classList.add("pwa-standalone");
  }
  try {
    const savedTheme = localStorage.getItem("menu-theme");
    const resolvedTheme =
      savedTheme === "light" || savedTheme === "dark"
        ? savedTheme
        : window.matchMedia?.("(prefers-color-scheme: dark)").matches
          ? "dark"
          : "light";
    document.documentElement.dataset.theme = resolvedTheme;
  } catch {
    /* Ignore storage access errors. */
  }
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      gcTime: 10 * 60_000,
    },
  },
});

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <MenuErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </MenuErrorBoundary>
  </React.StrictMode>,
);
