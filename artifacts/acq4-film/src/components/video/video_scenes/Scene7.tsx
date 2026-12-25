import { asset, at, Line, Ribbon, Stage, up, useTimeline } from '../kit';

const STEPS = [
  { who: 'Analyst', does: 'submits.' },
  { who: 'Reviewer', does: 'recommends.' },
  { who: 'Approver', does: 'approves.' },
];
const GAP = 160;

/** Shot 7. The ribbon has to pass through three different people. */
export function Scene7() {
  const root = useTimeline(5.5, (tl) => {
    tl.fromTo('.open', { clipPath: 'inset(0% 100% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.4, ease: 'power3.inOut' }, 0);
    STEPS.forEach((_, i) => {
      const t = 0.15 + i * 1.2;
      if (i) tl.to('.world', { x: `${-GAP * i}rem`, duration: 0.42, ease: 'power3.inOut' }, i * 1.2 - 0.24);
      tl.fromTo(`.s${i}`, { scale: 1.9, opacity: 0, rotation: -14 }, { scale: 1, opacity: 1, rotation: 0, duration: 0.26, ease: 'power4.in' }, t - 0.05);
      tl.fromTo(`.s${i}`, { y: 0 }, { y: '1.2rem', duration: 0.07, yoyo: true, repeat: 1 }, t + 0.21);
      up(tl, `.w${i}`, t + 0.2, 0.4);
      up(tl, `.d${i}`, t + 0.42, 0.4);
    });
    // Pull out until all three share the frame.
    tl.to('.world', { x: 0, scale: 0.365, duration: 0.6, ease: 'expo.inOut' }, 3.3);
    up(tl, '.a', 3.6, 0.4);
    up(tl, '.b', 3.85, 0.4);
    tl.to(['.a', '.b'], { yPercent: 125, duration: 0.35, ease: 'power3.in' }, 4.6);
    tl.to('.world', { scale: 0.02, x: '134rem', y: '26rem', duration: 0.55, ease: 'power3.in' }, 4.6);
  });
  return (
    <Stage root={root} z={6} className="s7">
      <div className="fill open" style={{ background: 'var(--gold)' }}>
        <div className="abs world" style={{ left: 0, top: 0, width: `${GAP * 3}rem`, height: '100rem', transformOrigin: '0 38%' }}>
          <Ribbon name="long" d="M-6 50 L540 50" style={{ width: '177.778rem' }} />
          {STEPS.map(({ who, does }, i) => (
            <div key={who}>
              <div className={`seal s${i}`} style={{ left: `${6 + GAP * i}rem`, top: '17rem' }}>
                <img src={asset('images/seal.png')} alt="" /><i />
              </div>
              <div className="wide" style={at(77 + GAP * i, 30, 14.5)}><Line name={`w${i}`}>{who}</Line></div>
              <div className="say" style={at(77 + GAP * i, 54, 15)}><Line name={`d${i}`}>{does}</Line></div>
            </div>
          ))}
        </div>
        <div className="say" style={at(8, 65, 13)}><Line name="a">Three people.</Line></div>
        <div className="say" style={at(8, 78.5, 13, { color: 'var(--ox)' })}><Line name="b">Never the same one twice.</Line></div>
      </div>
    </Stage>
  );
}
