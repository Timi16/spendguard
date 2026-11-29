// Every screen's code, loaded on demand. Kept apart from the router so a screen
// can be fetched before it is opened.

export const load = {
  shell: () => import("./components/AppShell"),
  home: () => import("./pages/Home"),
  send: () => import("./pages/Send"),
  rules: () => import("./pages/Rules"),
  activity: () => import("./pages/Activity"),
  onboard: () => import("./pages/Onboard"),
};

const ignore = () => {}; // A failed early fetch is tried again when it is needed.

/** Opens a link into the app faster: its screen is fetched with the shell, not after it. */
export function warmPath(path: string): void {
  if (!path.startsWith("/app")) return;
  load.shell().catch(ignore);
  const page = path.startsWith("/app/send") ? load.send : path.startsWith("/app/rules") || path.startsWith("/app/policies") ? load.rules : path.startsWith("/app/activity") ? load.activity : path.startsWith("/app/create") ? load.onboard : load.home;
  page().catch(ignore);
}

export function warmPages(): void {
  for (const page of [load.home, load.send, load.rules, load.activity]) page().catch(ignore);
}
