// GSAP is loaded after the page is on screen, and only when the person has not
// asked for reduced motion. Everything works and reads the same without it.

export type Gsap = typeof import("gsap").gsap;

export const stillness = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

let loading: Promise<Gsap | null> | null = null;

export function loadGsap(): Promise<Gsap | null> {
  if (stillness()) return Promise.resolve(null);
  loading ??= import("gsap")
    .then((m) => m.gsap)
    .catch(() => {
      loading = null;
      return null;
    });
  return loading;
}

/** Brings one illustration to life. Returns a function that stops it. */
export function playScene(g: Gsap, root: Element): () => void {
  const ctx = g.context(() => {
    const has = (c: string) => root.querySelector(c) !== null;
    const loop = { yoyo: true, repeat: -1, ease: "sine.inOut" };
    if (has(".bobA")) g.to(".bobA", { y: -7, duration: 1.1, ...loop });
    if (has(".bobB")) g.to(".bobB", { y: -11, rotation: 8, duration: 0.9, ...loop });
    if (has(".spinA")) g.to(".spinA", { rotation: 360, duration: 24, repeat: -1, ease: "none", svgOrigin: "0 0" });
    if (has(".fallA")) g.fromTo(".fallA", { y: -34 }, { y: 36, duration: 0.85, ease: "power1.in", stagger: { each: 0.28, repeat: -1 } });
    if (has(".dripA")) g.fromTo(".dripA", { scale: 0, svgOrigin: "214 128" }, { scale: 1, duration: 0.9, repeat: -1, repeatDelay: 0.3, ease: "back.out(2)" });
    if (has(".pulseA")) g.to(".pulseA", { scale: 1.13, svgOrigin: "52 121", duration: 0.55, ...loop });
    if (has(".runA")) {
      g.fromTo(".runA", { x: -34 }, { x: 92, duration: 2.5, ease: "power1.inOut", yoyo: true, repeat: -1, repeatDelay: 0.2 });
      g.to(".runA", { y: -9, duration: 0.17, yoyo: true, repeat: -1 });
      g.to(".legA", { rotation: 40, svgOrigin: "52 126", duration: 0.17, yoyo: true, repeat: -1 });
      g.to(".legB", { rotation: -40, svgOrigin: "78 126", duration: 0.17, yoyo: true, repeat: -1 });
    }
    if (has(".hopA")) g.to(".hopA", { y: -20, duration: 0.28, yoyo: true, repeat: 5, ease: "power2.out" });
    if (has(".popA")) g.from(".popA", { scale: 0, rotation: -160, duration: 0.5, stagger: 0.1, delay: 0.15, ease: "back.out(2.6)", transformOrigin: "50% 50%" });
    if (has(".dropA")) g.fromTo(".dropA", { y: -70, opacity: 1 }, { y: 52, opacity: 0, duration: 0.75, repeat: 3, ease: "power2.in" });
    if (has(".dial")) g.from(".dial", { rotation: -200, svgOrigin: "0 0", duration: 1.2, ease: "power2.out" });
    if (has(".stampA")) g.from(".stampA", { y: -26, rotation: -5, duration: 0.6, ease: "bounce.out", transformOrigin: "50% 0%" });
    if (has(".shrugA")) g.fromTo(".shrugA", { y: 7 }, { y: 0, duration: 0.4, ease: "back.out(4)" });
    if (has(".backA")) g.fromTo(".backA", { x: 110, y: -46, rotation: 220 }, { x: 0, y: 0, rotation: 0, duration: 0.75, ease: "bounce.out" });
    if (has(".boomA")) g.fromTo(".boomA", { rotation: 62, svgOrigin: "333 128" }, { rotation: 0, duration: 0.6, ease: "bounce.out" });
    if (has(".wobA")) g.fromTo(".wobA", { x: -7, rotation: -4 }, { x: 7, rotation: 4, duration: 1, transformOrigin: "50% 50%", ...loop });
  }, root);
  return () => ctx.revert();
}
