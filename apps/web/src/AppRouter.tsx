import { lazy, Suspense } from "react";
import { createBrowserRouter, Navigate, RouterProvider } from "react-router-dom";

import { Spinner } from "./components/ui";
import Landing from "./pages/Landing";

// The landing page loads on its own. Everything that needs the Stellar SDK is
// loaded when the app is opened, so the first visit stays light.
const AppShell = lazy(() => import("./components/AppShell"));
const Home = lazy(() => import("./pages/Home"));
const Send = lazy(() => import("./pages/Send"));
const Rules = lazy(() => import("./pages/Rules"));
const Activity = lazy(() => import("./pages/Activity"));
const Onboard = lazy(() => import("./pages/Onboard"));
const FundStep = lazy(() => import("./pages/Onboard").then((m) => ({ default: m.FundStep })));

const loading = (
  <main className="app">
    <div className="wrap">
      <Spinner label="Loading…" />
    </div>
  </main>
);

const router = createBrowserRouter([
  { path: "/", element: <Landing /> },
  {
    path: "/app",
    element: (
      <Suspense fallback={loading}>
        <AppShell />
      </Suspense>
    ),
    children: [
      { index: true, element: <Home /> },
      { path: "send", element: <Send /> },
      { path: "rules", element: <Rules /> },
      { path: "policies", element: <Navigate to="/app/rules" replace /> },
      { path: "activity", element: <Activity /> },
      { path: "create", element: <Onboard /> },
      { path: "create/fund", element: <FundStep /> },
    ],
  },
  { path: "*", element: <Navigate to="/" replace /> },
]);

export default function AppRouter() {
  return <RouterProvider router={router} />;
}
