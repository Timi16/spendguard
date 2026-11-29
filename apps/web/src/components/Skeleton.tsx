// What each screen looks like before its numbers arrive: the same cards and
// labels, with bars where the values will be.

import { useLocation } from "react-router-dom";

const Bone = ({ w, h = 18 }: { w: number | string; h?: number }) => <span className="bone" style={{ width: w, height: h }} />;

function Rows({ n }: { n: number }) {
  return (
    <section className="card list">
      {Array.from({ length: n }, (_, k) => (
        <div className="li" key={k}>
          <span className="ico" />
          <div className="li-main"><Bone w={`${52 - k * 6}%`} /><br /><Bone w={90} h={12} /></div>
          <Bone w={76} h={26} />
        </div>
      ))}
    </section>
  );
}

function Home() {
  return (
    <>
      <div className="hm">
        <section className="card spend lime"><div><b>Left to spend today</b><div className="bone-big"><Bone w={220} h={52} /></div></div><div><div className="meter" /><div className="row gap"><Bone w={128} h={46} /><Bone w={118} h={46} /></div></div></section>
        <section className="card spend"><div><b>In your vault</b><div className="bone-big"><Bone w={170} h={40} /></div></div><Bone w={180} h={38} /></section>
      </div>
      <div className="card rl">{["Per payment", "Per day", "Who you pay", "Wait to loosen"].map((l) => <div key={l}><span className="small muted">{l}</span><Bone w="70%" h={22} /></div>)}</div>
      <h2 className="h-sub">Recent</h2>
      <Rows n={4} />
    </>
  );
}

function Send() {
  return (
    <>
      <h1>Send USDC</h1>
      <div className="send">
        <section className="card pad stack"><div><span className="fld">Who to</span><Bone w="100%" h={52} /></div><div><span className="fld">How much</span><Bone w="100%" h={74} /></div><Bone w="100%" h={54} /></section>
        <section className="card"><div className="guardbox sky" /><div className="pad stack">{[0, 1, 2, 3].map((k) => <Bone key={k} w="100%" h={24} />)}</div></section>
      </div>
    </>
  );
}

function Rules() {
  return (
    <>
      <h1>Rules</h1>
      <div className="g2">
        <section className="card pad lime"><h3>Per payment</h3><div className="bone-big"><Bone w={130} h={40} /></div></section>
        <section className="card pad pink"><h3>Per day</h3><div className="bone-big"><Bone w={150} h={40} /></div></section>
      </div>
      <Rows n={3} />
    </>
  );
}

export function PageSkeleton() {
  const { pathname } = useLocation();
  return (
    <main className="app">
      <div className="wrap" role="status" aria-label="Loading">
        {pathname.startsWith("/app/send") ? <Send /> : pathname.startsWith("/app/rules") ? <Rules /> : pathname.startsWith("/app/activity") ? <><h1>Activity</h1><Rows n={6} /></> : <Home />}
      </div>
    </main>
  );
}
