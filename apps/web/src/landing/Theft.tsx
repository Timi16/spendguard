// The stolen-key example: one bar drains, the other is stopped by the guard.

import { useEffect, useRef } from "react";

import { Guard } from "../art/Scene";
import { loadGsap } from "../art/motion";

export function Theft() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let alive = true;
    let watch: IntersectionObserver | undefined;
    let revert: (() => void) | undefined;
    void loadGsap().then((g) => {
      const el = root.current;
      if (!g || !alive || !el || el.getBoundingClientRect().top < window.innerHeight * 0.8) return; // Already being read: leave it still.
      const pick = (c: string) => el.querySelector(c) as HTMLElement;
      const a = pick(".t-all");
      const b = pick(".t-some");
      const n = { a: 0, b: 0 };
      const show = () => {
        a.textContent = Math.round(n.a).toLocaleString("en-US");
        b.textContent = String(Math.round(n.b));
      };
      const ctx = g.context(() => {
        g.set([".b-all", ".b-some"], { width: 0 });
        g.set(".b-guard", { scale: 0, transformOrigin: "0% 100%" });
        show();
      }, el);
      revert = () => {
        ctx.revert();
        a.textContent = "1,000";
        b.textContent = "100";
      };
      watch = new IntersectionObserver(
        ([e]) => {
          if (!e.isIntersecting) return;
          watch?.disconnect();
          ctx.add(() => {
            g.timeline()
              .to(".b-all", { width: "100%", duration: 1.5, ease: "power1.in" }, 0)
              .to(n, { a: 1000, duration: 1.5, ease: "power1.in", onUpdate: show }, 0)
              .to(".b-some", { width: "10%", duration: 0.42, ease: "power1.in" }, 0.15)
              .to(n, { b: 100, duration: 0.42, ease: "power1.in", onUpdate: show }, 0.15)
              .to(".b-guard", { scale: 1, duration: 0.45, ease: "back.out(2.6)" }, 0.46)
              .fromTo(".bar-safe", { x: 0 }, { keyframes: { x: [0, 6, -4, 3, 0] }, duration: 0.35, ease: "none" }, 0.57);
          });
        },
        { threshold: 0.45 },
      );
      watch.observe(el);
    });
    return () => {
      alive = false;
      watch?.disconnect();
      revert?.();
    };
  }, []);

  return (
    <div className="bars" ref={root}>
      <div>
        <div className="row sp"><b>Normal wallet</b><b className="num"><span className="t-all">1,000</span> of 1,000 lost</b></div>
        <div className="bar"><i className="b-all" style={{ width: "100%" }} /></div>
      </div>
      <div>
        <div className="row sp"><b>SpendGuard, 100 a day</b><b className="num"><span className="t-some">100</span> lost in a day</b></div>
        <div className="bar bar-safe"><i className="b-some" style={{ width: "10%" }} /><Guard mood="no" width={43} className="b-guard" /></div>
      </div>
      <span className="small">Example with 1,000 USDC. With your list on, a thief can only pay people already on it.</span>
    </div>
  );
}
