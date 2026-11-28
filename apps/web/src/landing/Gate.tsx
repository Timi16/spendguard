// The playable demo: drag an amount and the guard decides. It plays itself
// until the visitor takes over, and never starts again unless they ask.

import { useCallback, useEffect, useRef, useState } from "react";

import { loadGsap, type Gsap } from "../art/motion";
import { Icon } from "../components/Icon";

const CAP = 50;
const LEFT = 60;
type Who = "mum" | "stranger";
type Mood = "ok" | "near" | "no";

function judge(v: number, who: Who): { mood: Mood; say: string; text: string } {
  if (v > CAP) return { mood: "no", say: "Too big. Max is 50.", text: "Blocked. Over 50 per payment." };
  if (who !== "mum") return { mood: "no", say: "I don't know them.", text: "Blocked. Not on your list." };
  return { mood: v >= 46 ? "near" : "ok", say: v >= 46 ? "Easy now…" : "Looks fine. Go ahead.", text: `Goes through. ${LEFT - v} left today.` };
}

const MOUTH: Record<Mood, string> = { ok: "M49 85Q65 99 81 85", near: "M52 89Q65 89 78 89", no: "M51 94Q65 85 79 94" };

export function Gate() {
  const [v, setV] = useState(40);
  const [who, setWho] = useState<Who>("mum");
  const [playing, setPlaying] = useState(false);
  const [gsap, setGsap] = useState<Gsap | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const demo = useRef<ReturnType<Gsap["timeline"]> | null>(null);
  const lastMood = useRef<Mood>("ok");
  const { mood, say, text } = judge(v, who);
  const blocked = mood === "no";

  const stop = useCallback(() => {
    demo.current?.kill();
    demo.current = null;
    setPlaying(false);
  }, []);

  const start = useCallback((g: Gsap) => {
    demo.current?.kill();
    const o = { v: 12 };
    const put = () => setV(Math.round(o.v));
    const wait = (t: ReturnType<Gsap["timeline"]>, s: number) => t.to({}, { duration: s });
    const t = g.timeline({ repeat: -1, repeatDelay: 0.5 });
    t.call(() => setWho("mum")).set(o, { v: 12, onUpdate: put }).to(o, { v: 40, duration: 1.3, ease: "power2.inOut", onUpdate: put });
    wait(t, 0.9).to(o, { v: 49, duration: 0.7, ease: "power1.in", onUpdate: put });
    wait(t, 0.45).to(o, { v: 78, duration: 0.4, ease: "power2.out", onUpdate: put });
    wait(t, 1.7).to(o, { v: 25, duration: 0.9, ease: "power2.inOut", onUpdate: put });
    wait(t, 0.6).call(() => setWho("stranger"));
    wait(t, 1.7).call(() => setWho("mum"));
    wait(t, 0.5).to(o, { v: 12, duration: 0.6, ease: "power2.inOut", onUpdate: put });
    demo.current = t;
    setPlaying(true);
  }, []);

  useEffect(() => {
    let alive = true;
    let watch: IntersectionObserver | undefined;
    void loadGsap().then((g) => {
      if (!g || !alive || !root.current) return;
      setGsap(() => g);
      g.set(root.current.querySelector(".r-pup"), { y: 3 });
      start(g);
      // Off screen, the demo waits.
      watch = new IntersectionObserver(([e]) => (e.isIntersecting ? demo.current?.play() : demo.current?.pause()), { threshold: 0.35 });
      watch.observe(root.current);
    });
    return () => {
      alive = false;
      watch?.disconnect();
      demo.current?.kill();
      demo.current = null;
    };
  }, [start]);

  // The eyes follow the amount, and the guard leans in as it nears the limit.
  useEffect(() => {
    if (!gsap || !root.current) return;
    const find = (c: string) => root.current!.querySelector(c);
    gsap.to(find(".r-pup"), { x: ((v - 60) / 60) * 4.5, duration: 0.25, overwrite: "auto" });
    gsap.to(find(".rig"), { rotation: blocked ? 0 : Math.max(0, (v - 30) / 20) * -6, svgOrigin: "65 148", duration: 0.35, overwrite: "auto" });
  }, [gsap, v, blocked]);

  useEffect(() => {
    const was = lastMood.current;
    lastMood.current = mood;
    if (!gsap || !root.current || was === mood) return;
    const ctx = gsap.context(() => {
      if (mood === "no") {
        gsap.fromTo(".jump", { y: 0 }, { keyframes: [{ y: -24, duration: 0.17, ease: "power2.out" }, { y: 0, duration: 0.34, ease: "bounce.out" }] });
        gsap.fromTo(".r-sign", { scale: 0, rotation: -90, svgOrigin: "122 42" }, { scale: 1, rotation: 0, duration: 0.42, ease: "back.out(2.6)" });
        gsap.fromTo(".gate-card", { x: 0 }, { keyframes: { x: [0, -9, 8, -6, 4, 0] }, duration: 0.4, ease: "none" });
        gsap.fromTo(".stamp", { opacity: 0, scale: 2.3, rotation: -26 }, { opacity: 1, scale: 1, rotation: -9, duration: 0.26, ease: "power3.in" });
      } else if (was === "no") {
        gsap.fromTo(".r-check", { scale: 0, svgOrigin: "117 53" }, { scale: 1, duration: 0.36, ease: "back.out(2.4)" });
      }
    }, root);
    return () => ctx.kill();
  }, [gsap, mood]);

  const take = () => {
    if (demo.current) stop();
  };

  return (
    <div className="gate" ref={root}>
      <div className="gate-top">
        <div className="bubble" aria-live={playing ? "off" : "polite"}>{say}</div>
        <svg width="118" height="136" viewBox="0 0 130 150" style={{ overflow: "visible" }} role="img" aria-label={blocked ? "The guard holding up a stop sign" : "The guard smiling"}>
          <g className="jump">
            <g className="rig" strokeLinecap="round" strokeLinejoin="round">
              <path d="M50 128v16M80 128v16M42 146h14M74 146h14M22 92c-12 4-16 16-10 24" fill="none" stroke="#16110c" strokeWidth="7" />
              <path d="M65 8 112 26v40c0 32-19 53-47 66-28-13-47-34-47-66V26z" fill="#2b4bff" stroke="#16110c" strokeWidth="4.5" />
              <path d="M65 8v124c-28-13-47-34-47-66V26z" fill="#fff" opacity=".13" />
              <circle cx="47" cy="60" r="12" fill="#fff" stroke="#16110c" strokeWidth="3.5" />
              <circle cx="83" cy="60" r="12" fill="#fff" stroke="#16110c" strokeWidth="3.5" />
              <g className="r-pup"><circle cx="47" cy="60" r="5" fill="#16110c" /><circle cx="83" cy="60" r="5" fill="#16110c" /></g>
              {blocked && <path d="m33 43 24 8M97 43l-24 8" stroke="#16110c" strokeWidth="6" />}
              <path d="M106 92c10-4 13-14 10-28" fill="none" stroke="#16110c" strokeWidth="7" />
              {blocked ? (
                <g className="r-sign">
                  <polygon points="113,20 131,20 144,33 144,51 131,64 113,64 100,51 100,33" fill="#ff6a4d" stroke="#16110c" strokeWidth="3.5" />
                  <path d="M111 42h22" stroke="#fff" strokeWidth="7" />
                </g>
              ) : (
                <g className="r-check">
                  <circle cx="117" cy="53" r="11" fill="#c9f04f" stroke="#16110c" strokeWidth="3.5" />
                  <path d="m112 53 4 4 6-7" fill="none" stroke="#16110c" strokeWidth="3" />
                </g>
              )}
              <path d={MOUTH[mood]} fill="none" stroke="#fff" strokeWidth="5" />
            </g>
          </g>
        </svg>
      </div>
      <div className="card pad gate-card">
        <div className="row sp">
          <b>Try a payment</b>
          {gsap && (
            <button type="button" className="pill demo" onClick={() => (playing ? stop() : start(gsap))}>
              <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><path d={playing ? "M2 1h3v10H2zM7 1h3v10H7z" : "M2 1l8 5-8 5z"} /></svg>
              {playing ? "Pause demo" : "Play demo"}
            </button>
          )}
        </div>
        <span className={`stamp${blocked ? " on" : ""}`} aria-hidden="true">Blocked</span>
        <div className="amt num">{v} <small>USDC</small></div>
        <input
          type="range" min="1" max="120" value={v} aria-label="Payment amount in USDC" aria-valuetext={`${v} USDC`}
          onPointerDown={take} onKeyDown={take} onChange={(e) => { take(); setV(Number(e.target.value)); }}
        />
        <div className="row sp small muted"><span>Limit 50 per payment</span><span>60 left today</span></div>
        <div className="row sp gate-who">
          <b className="small">Pay</b>
          <div className="seg" role="radiogroup" aria-label="Pay">
            <button type="button" role="radio" aria-checked={who === "mum"} onClick={() => { take(); setWho("mum"); }}>Mum</button>
            <button type="button" role="radio" aria-checked={who === "stranger"} onClick={() => { take(); setWho("stranger"); }}>A stranger</button>
          </div>
        </div>
        <div className={`verdict ${blocked ? "tomato" : "lime"}`}>
          <span className="dot"><Icon name={blocked ? "x" : "check"} size={13} /></span>
          <span>{text}</span>
        </div>
      </div>
    </div>
  );
}
