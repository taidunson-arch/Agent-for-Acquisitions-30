import { at, away, Fig, Line, Stage, Tag, up, useTimeline } from '../kit';

// Band height is each tier's share of $35,244,599. Width is each side's share.
const TOTAL = 35_244_599;
const TIERS = [
  { name: 'Capital and 8% preferred', lp: 90, dollars: 20_433_990, size: 6 },
  { name: 'Up to a 13% IRR', lp: 80, dollars: 5_466_752, size: 5.6 },
  { name: 'Up to an 18% IRR', lp: 70, dollars: 7_522_437, size: 6 },
  { name: 'Above 18%', lp: 60, dollars: 1_821_420, size: 3.3 },
];
const heights = TIERS.map((t) => (t.dollars / TOTAL) * 100);
const top = (i: number) => heights.slice(0, i).reduce((a, b) => a + b, 0);

/** Shot 5. The frame itself is the money, divided. */
export function Scene5() {
  const root = useTimeline(5.55, (tl) => {
    tl.fromTo('.base', { yPercent: -100 }, { yPercent: 0, duration: 0.42, ease: 'power3.out' }, 0);
    TIERS.forEach((_, i) => {
      const t = [0, 0.3, 0.9, 1.5][i];
      tl.fromTo(`.k${i}`, { y: i ? `-${heights[i]}rem` : '-100rem' }, { y: 0, duration: 0.42, ease: 'power3.out' }, t);
      tl.fromTo(`.k${i} .gp`, { xPercent: 101 }, { xPercent: 0, duration: 0.45, ease: 'expo.out' }, t + 0.3);
      tl.fromTo(`.k${i} .txt`, { opacity: 0, x: '-4rem' }, { opacity: 1, x: 0, duration: 0.35, ease: 'power2.out' }, t + 0.25);
    });
    up(tl, '.n1', 2.4, 0.45);
    tl.fromTo('.m1 .c', { yPercent: 140 }, { yPercent: 0, duration: 0.45, ease: 'expo.out', stagger: 0.02 }, 2.5);
    up(tl, '.n2', 3.0, 0.45);
    tl.fromTo('.m2 .c', { yPercent: 140 }, { yPercent: 0, duration: 0.45, ease: 'expo.out', stagger: 0.02 }, 3.1);
    away(tl, '.n1', 4.4); away(tl, '.n2', 4.45);
    tl.to(['.m1 .c', '.m2 .c'], { yPercent: -150, duration: 0.3, ease: 'power3.in', stagger: 0.01 }, 4.35);
    // The two owners walk away with their shares.
    tl.set(['.base', '.k0 .rule'], { visibility: 'hidden' }, 4.78);
    tl.to('.stag', { opacity: 0, duration: 0.2 }, 4.5);
    TIERS.forEach((_, i) => {
      tl.to(`.k${i} .lp`, { xPercent: -101, duration: 0.55, ease: 'power3.inOut' }, 4.72 + i * 0.05);
      tl.to(`.k${i} .gp`, { xPercent: 102, duration: 0.5, ease: 'power3.inOut' }, 4.72 + i * 0.05);
    });
  });
  return (
    <Stage root={root} z={7} className="s5">
      <div className="fill base" style={{ background: 'var(--ink)' }} />
      {TIERS.map(({ name, lp, size }, i) => (
        <div key={name} className="fill" style={{ top: `${top(i)}rem`, height: `${heights[i]}rem`, bottom: 'auto', overflow: 'hidden', zIndex: 4 - i }}>
          <div className={`tier k${i}`} style={{ height: '100%' }}>
            <div className="lp" style={{ right: `${100 - lp}%`, background: ['var(--cream)', 'var(--vellum)', 'var(--cream)', 'var(--vellum)'][i] }}>
              {i === 0 ? (
                <>
                  <span className="say txt" style={at(8, 6, size)}>{name}</span>
                  <Fig className="txt" style={at(6.6, 20.5, 29)}>90%</Fig>
                </>
              ) : (
                <span className="txt" style={{ paddingLeft: '8rem', display: 'flex', alignItems: 'center', gap: '3.5rem' }}>
                  <Fig style={{ fontSize: `${[0, 10, 14, 3.6][i]}rem` }}>{`${lp}%`}</Fig><span className="say" style={{ fontSize: `${size}rem` }}>{name}</span>
                </span>
              )}
            </div>
            <div className="gp" style={{ width: `${100 - lp}%`, justifyContent: 'center' }}>
              <Fig style={{ fontSize: `${[6.2, 10, 14, 3.6][i]}rem` }}>{`${100 - lp}%`}</Fig>
            </div>
          </div>
        </div>
      ))}
      <div className="fill" style={{ zIndex: 9 }}>
        <div className="body" style={at(85, 18, 3.4)}><Line name="n1">Investors receive</Line></div>
        <div className="m1" style={at(84.6, 23.2, 9.8, { overflow: 'hidden' })}><Fig>$29,122,551</Fig></div>
        <div className="body" style={at(85, 36, 3.4, { color: 'var(--ox)' })}><Line name="n2">Sponsor receives</Line></div>
        <div className="m2" style={at(84.6, 41.2, 9.8, { overflow: 'hidden', color: 'var(--ox)' })}><Fig>$6,122,048</Fig></div>
        <span className="stag"><Tag style={{ left: '85rem', top: '7.2rem' }} /></span>
      </div>
    </Stage>
  );
}
