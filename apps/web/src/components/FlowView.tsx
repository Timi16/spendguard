import { useEffect, useRef, useState, type ReactNode } from "react";

import { Scene } from "../art/Scene";
import { stillness } from "../art/motion";
import { drawCoin, type SceneName } from "../art/scenes";
import { formatUsdc } from "../lib/amount";

/** One moment in a money flow: a picture, what is happening, what to do next. */
export function FlowView({
  scene,
  steps,
  title,
  line,
  children,
  actions,
  shake,
  rain,
}: {
  scene: SceneName;
  steps?: [number, number];
  title: string;
  line?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  shake?: boolean;
  rain?: boolean;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  // Each new moment is announced by moving focus to its heading.
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, [title, scene]);
  return (
    <div className={`flowview${shake ? " shake" : ""}`} key={scene + title}>
      {steps && (
        <div className="steps" role="img" aria-label={`Step ${steps[0]} of ${steps[1]}`}>
          {Array.from({ length: steps[1] }, (_, k) => <i key={k} className={k < steps[0] ? "on" : ""} />)}
        </div>
      )}
      <Scene name={scene} />
      {rain && <CoinRain />}
      <div className="fb">
        <h2 ref={heading} tabIndex={-1}>{title}</h2>
        {line && <p className="line">{line}</p>}
        {children}
        {actions && <div className="acts">{actions}</div>}
      </div>
    </div>
  );
}

export function Track() {
  return <div className="track"><i /></div>;
}

const COIN = drawCoin();

function CoinRain() {
  // Spread out by position in the list, so it looks scattered but is stable.
  return (
    <div className="rain" aria-hidden="true">
      {Array.from({ length: 20 }, (_, k) => (
        <svg
          key={k}
          viewBox="-17 -17 34 34"
          style={{ left: `${(k * 37) % 93}%`, animationDelay: `${((k * 53) % 60) / 100}s`, animationDuration: `${1.2 + ((k * 29) % 90) / 100}s` }}
          dangerouslySetInnerHTML={{ __html: COIN }}
        />
      ))}
    </div>
  );
}

/** A balance that counts from one amount to another. */
export function CountUp({ from, to }: { from: bigint; to: bigint }) {
  const [shown, setShown] = useState(() => (stillness() ? to : from));
  useEffect(() => {
    if (stillness()) return;
    const start = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const t = Math.min(1, (now - start) / 1100);
      const eased = BigInt(Math.round((1 - (1 - t) ** 3) * 10_000));
      setShown(t === 1 ? to : from + ((to - from) * eased) / 10_000n / 100_000n * 100_000n);
      if (t < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [from, to]);
  return <span className="num">{formatUsdc(shown)} USDC</span>;
}

export function Receipt({ rows, total, stamp }: { rows: [string, string][]; total: string; stamp: string }) {
  return (
    <div>
      <div className="slot" />
      <div className="drop">
        <div className="rcp">
          <span className="rstamp" aria-hidden="true">{stamp}</span>
          {rows.map(([k, v]) => <div key={k}><span>{k}</span><span>{v}</span></div>)}
          <div className="tot"><span>Total</span><span>{total}</span></div>
        </div>
      </div>
    </div>
  );
}
