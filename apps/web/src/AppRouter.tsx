import { lazy, Suspense } from "react";
import { createBrowserRouter, Navigate, RouterProvider, useLocation } from "react-router-dom";

import { Frame } from "./components/Frame";
import { PageSkeleton } from "./components/Skeleton";
import { Spinner } from "./components/ui";
import Landing from "./pages/Landing";
import { load, warmPath } from "./routes";
import { useWallet } from "./wallet/context";

// The landing page loads on its own. Everything that needs the Stellar SDK is
// loaded when the app is opened, so the first visit stays light.
warmPath(window.location.pathname);
const AppShell = lazy(load.shell);
const Home = lazy(load.home);
const Send = lazy(load.send);
const Rules = lazy(load.rules);
const Activity = lazy(load.activity);
const Onboard = lazy(load.onboard);
const FundStep = lazy(() => load.onboard().then((m) => ({ default: m.FundStep })));

/** Shown while the app's code arrives: the sidebar and card outlines. */
function Opening() {
  const { address } = useWallet();
  const { pathname } = useLocation();
  if (!address || pathname.startsWith("/app/create")) {
    return <main className="app"><div className="wrap"><Spinner label="Loading…" /></div></main>;
  }
  return <Frame owner={address}><PageSkeleton /></Frame>;
}

const router = createBrowserRouter([
  { path: "/", element: <Landing /> },
  {
    path: "/app",
    element: (
      <Suspense fallback={<Opening />}>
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
