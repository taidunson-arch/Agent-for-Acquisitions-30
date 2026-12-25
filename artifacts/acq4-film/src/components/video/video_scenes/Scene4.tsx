import { at, away, draw, Fig, Line, Ribbon, Stage, Tag, up, useTimeline } from '../kit';

/** Heights are true to scale from zero: 1.9 frame units per $1M. */
const h = (v: number) => (v / 1e6) * 1.9;
const LOAN = 29_452_889;
const TESTS = [
  { label: 'Loan to value', v: 36_790_637, bg: 'var(--cream)' },
  { label: 'Debt yield', v: 33_287_411, bg: 'var(--tan)' },
  { label: 'Loan to cost', v: 29_822_713, bg: 'var(--gold)' },
  { label: 'Debt coverage', v: LOAN, bg: 'var(--gold)' },
];
const CUT = 100 - h(LOAN);

/** Shot 4. A ribbon cuts four towers to what the weakest test supports. */
export function Scene4() {
  const root = useTimeline(5.5, (tl) => {
    // The ceiling line from shot 3 opens into this one.
    tl.fromTo('.open', { clipPath: 'inset(58% 0% 42% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.5, ease: 'expo.inOut' }, 0);
    up(tl, '.a', 0.25);
    TESTS.forEach((_, i) => {
      tl.fromTo(`.t${i}`, { yPercent: 100 }, { yPercent: 0, duration: 0.7, ease: 'expo.out' }, 0.2 + i * 0.3);
      tl.fromTo(`.t${i} .txt`, { opacity: 0, y: '2rem' }, { opacity: 1, y: 0, duration: 0.35 }, 0.5 + i * 0.3);
    });
    draw(tl, 'cut', 2.18, 0.22, 'power4.in');
    away(tl, '.a', 2.1);
    TESTS.slice(0, 3).forEach((_, i) => {
      tl.to(`.cap${i}`, { x: `${10 + i * 3}rem`, rotation: 7 + i * 3, duration: 0.55, ease: 'power2.out' }, 2.42 + i * 0.07);
      tl.to(`.cap${i}`, { y: '85rem', duration: 0.65, ease: 'power2.in' }, 2.6 + i * 0.07);
    });
    tl.fromTo('.hit', { opacity: 0 }, { opacity: 1, duration: 0.12 }, 2.42);
    tl.set('.t3 .txt', { color: 'var(--cream)' }, 2.42);
    up(tl, '.b', 2.45, 0.45);
    tl.fromTo('.loan .c', { yPercent: 140 }, { yPercent: 0, duration: 0.5, ease: 'expo.out', stagger: 0.025 }, 2.55);
    up(tl, '.d', 3.35, 0.5);
    tl.to('.towers', { y: '4rem', duration: 0.55, ease: 'power2.in' }, 4.25);
    tl.to('.towers', { y: '70rem', duration: 0.4, ease: 'power2.in' }, 4.8);
  });
  return (
    <Stage root={root} z={4} className="s4">
      <div className="fill open" style={{ background: 'var(--vellum)' }}>
        <div className="say" style={at(8, 9, 13)}><Line name="a">Four lender tests.</Line></div>
        <div className="say" style={at(8, 10.5, 13)}><Line name="b">One loan.</Line></div>
        <div className="loan" style={at(66, 11, 15, { color: 'var(--ox)', overflow: 'hidden' })}><Fig>$29,452,889</Fig></div>
        <div className="body" style={at(66.8, 27.4, 3.6)}><Line name="d">Coverage at 1.25x sets the size.</Line></div>
        <div className="fill towers">
          {TESTS.map(({ label, v, bg }, i) => (
            <div key={label} className={`tower t${i}`} style={{ left: `${8 + i * 41.26}rem`, height: `${h(v)}rem` }}>
              <div className={`abs sheets cap${i}`} style={{ left: 0, right: 0, top: 0, height: `${h(v) - h(LOAN) + 0.05}rem`, backgroundColor: bg, transformOrigin: '100% 100%' }} />
              <div className="abs sheets" style={{ left: 0, right: 0, bottom: 0, height: `${h(LOAN)}rem`, backgroundColor: bg }} />
              {i === 3 && <div className="abs hit sheets" style={{ left: 0, right: 0, bottom: 0, height: `${h(LOAN)}rem`, backgroundColor: 'var(--ox)', opacity: 0 }} />}
              <div className="abs txt" style={{ left: '2.6rem', bottom: '6rem' }}>
                <div className="say" style={{ fontSize: '5.6rem', marginBottom: '1.2rem' }}>{label}</div>
                <Fig style={{ fontSize: '4.7rem' }}>{`$${v.toLocaleString('en-US')}`}</Fig>
              </div>
            </div>
          ))}
          <Ribbon name="cut" w={1.6} d={`M-2 ${CUT} L180 ${CUT}`} />
        </div>
        <Tag style={{ right: '8rem', top: '4rem' }} />
      </div>
    </Stage>
  );
}
