// Shapes you can grab and throw. They spring back home. Pointer devices only,
// so they can never get in the way of scrolling on a phone.

import { loadGsap } from "../art/motion";

export async function makeStickers(root: HTMLElement): Promise<() => void> {
  if (!matchMedia("(min-width: 861px) and (pointer: fine)").matches) return () => {};
  const gsap = await loadGsap();
  if (!gsap) return () => {};
  const [{ Draggable }, { InertiaPlugin }] = await Promise.all([import("gsap/Draggable"), import("gsap/InertiaPlugin")]);
  gsap.registerPlugin(Draggable, InertiaPlugin);
  const made = [...root.querySelectorAll<SVGElement>(".stick")].flatMap((el) => {
    const home = () => {
      gsap.to(el, { x: 0, y: 0, rotation: 0, duration: 1.1, ease: "elastic.out(1,.55)", delay: 0.25 });
    };
    return Draggable.create(el, {
      type: "x,y",
      inertia: true,
      zIndexBoost: false,
      onPress() {
        gsap.killTweensOf(el);
        gsap.to(el, { scale: 1.08, duration: 0.15 });
      },
      onDrag(this: Draggable.Vars & { deltaX: number }) {
        gsap.to(el, { rotation: this.deltaX * 2.2, duration: 0.2, overwrite: "auto" });
      },
      onRelease(this: { isThrowing: boolean }) {
        gsap.to(el, { scale: 1, duration: 0.3, ease: "back.out(3)" });
        if (!this.isThrowing) home();
      },
      onThrowComplete: home,
    });
  });
  return () => {
    for (const d of made) d.kill();
    gsap.set(root.querySelectorAll(".stick"), { clearProps: "transform" });
  };
}
