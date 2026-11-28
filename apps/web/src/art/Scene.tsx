import { useEffect, useMemo, useRef, type CSSProperties } from "react";

import { loadGsap, playScene } from "./motion";
import { burstPoints, drawGuard, drawScene, type SceneName } from "./scenes";

export function Scene({ name }: { name: SceneName }) {
  const ref = useRef<HTMLDivElement>(null);
  const { ground, markup } = useMemo(() => drawScene(name), [name]);
  useEffect(() => {
    let stop: (() => void) | undefined;
    let alive = true;
    void loadGsap().then((g) => {
      if (g && alive && ref.current) stop = playScene(g, ref.current);
    });
    return () => {
      alive = false;
      stop?.();
    };
  }, [name]);
  // The markup is fixed text from scenes.ts, never anything a person typed.
  return <div className="scene" ref={ref} style={{ background: ground }} dangerouslySetInnerHTML={{ __html: markup }} />;
}

/** The guard on its own. `mood` picks the face. */
export function Guard({ mood = "ok", width = 80, className, style }: { mood?: "ok" | "no" | "idle"; width?: number; className?: string; style?: CSSProperties }) {
  const markup = useMemo(
    () =>
      mood === "no"
        ? drawGuard({ m: "sad", b: "mad", l: "hip", r: "up", over: SIGN })
        : mood === "idle"
          ? drawGuard({ m: "flat", l: "hip", r: "hip", look: [-4, 1] })
          : drawGuard({ m: "ok", l: "down", r: "up" }),
    [mood],
  );
  return (
    <svg className={className} style={{ overflow: "visible", ...style }} width={width} height={(width * 150) / 130} viewBox="0 0 130 150" aria-hidden="true" dangerouslySetInnerHTML={{ __html: markup }} />
  );
}

const SIGN = `<g transform="translate(0 4)"><polygon points="113,20 131,20 144,33 144,51 131,64 113,64 100,51 100,33" fill="#ff6a4d" stroke="#16110c" stroke-width="3.500" stroke-linejoin="round"/><path d="M111 42h22" stroke="#fff" stroke-width="7" stroke-linecap="round"/></g>`;

interface ShapeProps {
  size: number;
  fill: string;
  className?: string;
  style?: CSSProperties;
}

const ink = { stroke: "#16110c", strokeWidth: 2.5, vectorEffect: "non-scaling-stroke" } as const;

export function Burst({ size, fill, points = 12, className = "", style }: ShapeProps & { points?: number }) {
  return (
    <svg className={`shape ${className}`} style={style} width={size} height={size} viewBox="-50 -50 100 100" aria-hidden="true">
      <polygon points={burstPoints(points, 48)} fill={fill} {...ink} />
    </svg>
  );
}

export function Donut({ size, fill, hole, className = "", style }: ShapeProps & { hole?: string }) {
  return (
    <svg className={`shape ${className}`} style={style} width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="46" fill={fill} {...ink} />
      {hole && <circle cx="50" cy="50" r="22" fill={hole} {...ink} />}
    </svg>
  );
}

export function Quarter({ size, fill, className = "", style }: ShapeProps) {
  return (
    <svg className={`shape ${className}`} style={style} width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <path d="M4 96V4c50 0 92 42 92 92z" fill={fill} {...ink} />
    </svg>
  );
}

export function Squiggle({ className = "", style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg className={`shape ${className}`} style={style} width={120} height={34} viewBox="0 0 120 34" aria-hidden="true">
      <path d="M5 17q14-26 27.5 0t27.5 0 27.5 0 27.5 0" fill="none" stroke="#16110c" strokeWidth={5} strokeLinecap="round" />
    </svg>
  );
}
