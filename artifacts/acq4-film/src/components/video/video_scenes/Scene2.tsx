import { asset, Fig, Stage, Tag, useTimeline } from '../kit';

const YEARS = [
  { y: 5, noi: '$3,109,950', bg: 'var(--cream)' },
  { y: 4, noi: '$3,034,525', bg: 'var(--vellum)' },
  { y: 3, noi: '$2,960,519', bg: 'var(--tan)' },
  { y: 2, noi: '$2,782,218', bg: 'var(--gold)' },
  { y: 1, noi: '$2,503,187', bg: 'var(--gold-deep)' },
];
const STEP = 0.73;

/** Shot 2. Reverse dolly: each earlier year arrives from behind the lens. */
export function Scene2() {
  const root = useTimeline(5.5, (tl) => {
    YEARS.forEach(({ y }, i) => {
      const el = `.y${y}`;
      const arrive = i * 0.8;
      tl.fromTo(el, { scale: i ? 2.1 : 1.25 }, { scale: 1, duration: 0.62, ease: 'expo.out' }, arrive);
      tl.fromTo(`${el} .row > *`, { opacity: 0, y: '-3rem' }, { opacity: 1, y: 0, duration: 0.3, ease: 'power2.out', stagger: 0.08 }, arrive + 0.12);
      for (let k = i + 1; k < YEARS.length; k++) {
        tl.to(el, { scale: STEP ** (k - i), duration: 0.62, ease: 'expo.out' }, k * 0.8);
      }
      // Everything falls away down the tunnel.
      tl.to(el, { scale: 0, duration: 0.5, ease: 'power2.in' }, 4.0 + i * 0.015);
    });
    tl.to('.lead', { scaleY: 1, duration: 0.5, ease: 'power2.out' }, 0.8);
    tl.to('.lead', { scaleY: 0, duration: 0.4, ease: 'power2.in' }, 4.05);
    tl.set('.today', { visibility: 'visible' }, 3.95);
    tl.fromTo('.word', { scale: 2.4, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.45, ease: 'expo.out' }, 4.4);
  });
  return (
    <Stage root={root} z={2} className="s2">
      <div className="fill" style={{ background: 'var(--cream)' }} />
      <div className="fill today" style={{ background: 'var(--ox)', visibility: 'hidden' }} />
      {[...YEARS].reverse().map(({ y, noi, bg }) => (
        <div key={y} className={`year y${y}`} style={{ background: bg }}>
          <div className="row">
            <span className="say" style={{ fontSize: '9rem' }}>Year {y}</span>
            <span style={{ display: 'flex', alignItems: 'baseline', gap: '2rem' }}>
              <span className="body" style={{ fontSize: '3.4rem' }}>Net operating income</span>
              <Fig style={{ fontSize: '8rem' }}>{noi}</Fig>
            </span>
          </div>
          {y === 5 && (
            <div className="model" style={{ left: '44.4rem', top: '6.4rem', width: '83.2rem', height: '83.2rem' }}>
              <img src={asset('images/model.png')} alt="" />
            </div>
          )}
        </div>
      ))}
      <div className="abs lead" style={{ left: '78.9rem', top: '61rem', width: '20rem', height: '39rem', background: 'linear-gradient(90deg, var(--ox-deep), var(--ox-lit) 40% 60%, var(--ox-deep))', clipPath: 'polygon(46% 0, 54% 0, 69% 100%, 31% 100%)', transform: 'scaleY(0)', transformOrigin: '50% 0' }} />
      <div className="fill" style={{ display: 'grid', placeItems: 'center' }}>
        <span className="say word" style={{ fontSize: '30rem', color: 'var(--cream)', opacity: 0 }}>Today.</span>
      </div>
      <Tag style={{ left: '9rem', bottom: '5.5rem' }} />
    </Stage>
  );
}
