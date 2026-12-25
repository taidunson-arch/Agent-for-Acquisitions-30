import { at, away, Fig, Line, Stage, Tag, up, useTimeline } from '../kit';

const BID = 38_710_874;
const HIT = 2.4;
/** Prices sit at true relative spacing: 8 frame units per $1M. */
const y = (price: number) => 58 - ((price - BID) / 1e6) * 8;
const LIMITS = [
  { id: 'irr', label: 'Levered IRR, 15.5% minimum', value: '$42,125,174', price: 42_125_174, time: 3.0 },
  { id: 'em', label: 'Equity multiple, 1.85x minimum', value: '$43,266,846', price: 43_266_846, time: 3.6 },
];

/** Shot 3. The price climbs until the lowest limit stops it. */
export function Scene3() {
  const root = useTimeline(7.9, (tl) => {
    const cells = root.current!.querySelectorAll('.count .c');
    const show = (v: number) => {
      [...`$${Math.round(v).toLocaleString('en-US')}`].forEach((ch, i) => { if (cells[i]) cells[i].textContent = ch; });
    };
    const n = { v: 11_204_318 };
    show(n.v);
    tl.fromTo('.old', { scale: 1, opacity: 1 }, { scale: 0.5, opacity: 0, y: '-30rem', duration: 0.4, ease: 'power3.in' }, 0);
    up(tl, '.q', 0.3);
    tl.fromTo('.count', { y: '46rem' }, { y: '13rem', duration: 0.45, ease: 'expo.out' }, 0.35);
    tl.to('.count', { y: 0, duration: HIT - 0.8, ease: 'power2.in' }, 0.8);
    tl.to(n, { v: BID, duration: HIT - 0.8, ease: 'power2.in', onUpdate: () => show(n.v) }, 0.8);
    tl.fromTo('.stop', { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.6, ease: 'power2.out' }, 1.2);
    // Impact: the ceiling bows, the frame jolts, the number drops back a hair.
    tl.to('.stop', { attr: { d: 'M0 58 Q88.9 49 177.8 58' }, duration: 0.07, ease: 'power2.out' }, HIT);
    tl.to('.stop', { attr: { d: 'M0 58 Q88.9 58 177.8 58' }, duration: 0.7, ease: 'elastic.out(1.1, .28)' }, HIT + 0.07);
    tl.fromTo('.jolt', { y: 0 }, { y: '-1.8rem', duration: 0.06, yoyo: true, repeat: 1 }, HIT);
    tl.to('.count', { y: '2rem', duration: 0.35, ease: 'power3.out' }, HIT + 0.06);
    up(tl, '.why', HIT + 0.15, 0.4);
    up(tl, '.rule', HIT + 0.5, 0.45);
    LIMITS.forEach(({ id, time }) => {
      tl.fromTo(`.${id} .limit`, { scaleX: 0 }, { scaleX: 1, duration: 0.5, ease: 'expo.out' }, time);
      tl.fromTo(`.${id} .txt`, { opacity: 0, y: '1rem' }, { opacity: 1, y: 0, duration: 0.35 }, time + 0.12);
    });
    tl.fromTo('.ask', { x: '60rem', opacity: 0 }, { x: 0, opacity: 1, duration: 0.5, ease: 'expo.out' }, 4.5);
    away(tl, '.rule', 5.1);
    tl.fromTo('.gapbar', { scaleY: 0 }, { scaleY: 1, duration: 0.5, ease: 'expo.out' }, 5.2);
    up(tl, '.under', 5.4, 0.45);
    // Only the ceiling line survives into the next shot.
    tl.to(['.irr', '.em', '.askrow', '.gapbar'], { opacity: 0, duration: 0.3, stagger: 0.05 }, 6.45);
    ['.q', '.why', '.under'].forEach((l) => away(tl, l, 6.5));
    tl.to('.count', { y: '46rem', duration: 0.5, ease: 'power3.in' }, 6.65);
  });
  return (
    <Stage root={root} z={3} className="s3">
      <div className="fill" style={{ background: 'var(--ox)', color: 'var(--cream)' }}>
        <div className="fill jolt">
          <div className="fill" style={{ display: 'grid', placeItems: 'center' }}><span className="say old" style={{ fontSize: '30rem' }}>Today.</span></div>
          <div className="say" style={at(8, 5.5, 8.2)}><Line name="q">What is the most you can pay?</Line></div>
          {LIMITS.map(({ id, label, value, price }) => (
            <div key={id} className={id}>
              <div className="limit" style={{ top: `${y(price)}rem` }} />
              <div className="body txt" style={{ position: 'absolute', left: '8rem', width: '161.8rem', top: `${y(price) - 4.2}rem`, display: 'flex', justifyContent: 'space-between', fontSize: '3.3rem', color: 'hsl(42 47% 90% / .82)' }}><span>{label}</span><span>{value}</span></div>
            </div>
          ))}
          <div className="askrow"><div className="ask abs" style={{ left: '68rem', width: '101.8rem', top: `${y(41_500_000)}rem` }}>
            <div style={{ height: '.45rem', background: 'var(--cream)' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', paddingTop: '1rem' }}>
              <span className="say" style={{ fontSize: '5.2rem' }}>They are asking</span><Fig style={{ fontSize: '5.6rem' }}>$41,500,000</Fig>
            </div>
          </div></div>
          <div className="gapbar abs" style={{ left: '171rem', top: `${y(41_500_000)}rem`, width: '.9rem', height: `${58 - y(41_500_000)}rem`, background: 'var(--gold)', transformOrigin: '50% 100%' }} />
          <svg className="fill" viewBox="0 0 177.778 100" fill="none" style={{ width: '100%', height: '100%', overflow: 'visible' }}>
            <path className="stop" d="M0 58 Q88.9 58 177.8 58" pathLength={1} strokeDasharray={1} stroke="var(--gold)" strokeWidth={1.4} />
          </svg>
          <div className="body" style={at(8, 51.2, 4, { color: 'var(--gold)' })}><Line name="why">Yield spread, 125 bps minimum</Line></div>
          <div className="count" style={at(8.9, 60, 23.2)}><Fig>$38,710,874</Fig></div>
          <div className="say" style={at(8, 87.5, 6.6)}><Line name="rule">The lowest limit wins.</Line></div>
          <div className="say" style={at(8, 87.5, 6.6)}><Line name="under">$2,789,126 less than the asking price.</Line></div>
        </div>
        <Tag style={{ right: '8rem', top: '7rem' }} />
      </div>
    </Stage>
  );
}
