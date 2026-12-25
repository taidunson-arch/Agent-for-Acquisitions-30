import { at, Brand, Fig, Line, Rosette, Stage, useTimeline, up } from '../kit';

const WORD = [...'NEGOTIATE'];
// Diamond aperture centred on shot 7's token.
const diamond = (r: number) => `polygon(165.6rem ${74 - r}rem, ${165.6 + r}rem 74rem, 165.6rem ${74 + r}rem, ${165.6 - r}rem 74rem)`;

export function Scene8() {
  const root = useTimeline(5.02, (tl) => {
    tl.fromTo('.cert', { clipPath: diamond(4) }, { clipPath: diamond(250), duration: 0.6, ease: 'power3.in' }, 0);
    tl.set('.cert', { clipPath: 'none' }, 0.61);
    tl.fromTo('.rosette', { rotation: -30, scale: 0.86 }, { rotation: 12, scale: 1, duration: 5, ease: 'power2.out' }, 0);
    tl.fromTo('.band', { scaleX: 0 }, { scaleX: 1, duration: 0.45, ease: 'expo.out' }, 0.38);
    tl.fromTo('.letter', { yPercent: 115 }, { yPercent: 0, duration: 0.55, ease: 'expo.out', stagger: 0.045 }, 0.5);
    up(tl, '.v0', 0.85);
    tl.fromTo('.trace', { scaleX: 0 }, { scaleX: 1, duration: 0.7, ease: 'expo.inOut' }, 1.05);
    tl.fromTo('.p1', { yPercent: 115 }, { yPercent: 0, duration: 0.5, ease: 'expo.out' }, 1.5); up(tl, '.k1', 1.4);
    tl.fromTo('.p2', { yPercent: 115 }, { yPercent: 0, duration: 0.5, ease: 'expo.out' }, 1.8); up(tl, '.k2', 1.7);
    up(tl, '.b1', 2.2); up(tl, '.b2', 2.5);
    // The band closes over the page and becomes shot 1's black.
    tl.to('.word', { opacity: 0, duration: 0.25 }, 4.72);
    tl.to('.trace', { opacity: 0, duration: 0.15 }, 4.5);
    tl.to('.shut', { y: 0, duration: 0.42, ease: 'power3.inOut' }, 4.55);
  });
  const price = (left: number, n: number, label: string, value: string) => (
    <>
      <div className="say" style={at(left, 76, 4.2)}><Line name={`k${n}`}>{label}</Line></div>
      <div style={at(left - 0.4, 82.5, 8.6, { overflow: 'hidden', height: '8.6rem', lineHeight: 1 })}><Fig className={`p${n}`}>{value}</Fig></div>
    </>
  );
  return (
    <Stage root={root} z={70} hold={0.02}>
      <div className="cert fill" style={{ background: 'var(--vellum)', color: 'var(--ink)' }}>
        <Rosette className="rosette abs" style={{ left: '29.889rem', top: '-9rem', width: '118rem', height: '118rem', opacity: 0.42, willChange: 'transform' }} />
        <div className="say" style={at(0, 14.5, 6.4, { right: 0, textAlign: 'center' })}><Line name="v0">The engine’s verdict on The Veranda</Line></div>
        {price(9, 1, 'Target', '$26.54M')}
        {price(56, 2, 'Ceiling', '$27.26M')}
        <div style={at(0, 76, 8.6, { left: 'auto', right: '9rem', textAlign: 'right' })}>
          <Line name="b1"><Brand /></Line>
          <div className="body" style={{ fontSize: '3.3rem', marginTop: '1.4rem', fontWeight: 500 }}><Line name="b2">Agent for Acquisitions 3.0</Line></div>
        </div>
        <div className="shut abs ink" style={{ left: 0, right: 0, top: '-1rem', height: '32.2rem', transform: 'translateY(-33rem)' }} />
        <div className="shut abs ink" style={{ left: 0, right: 0, top: '68.8rem', height: '32.2rem', transform: 'translateY(33rem)' }} />
        <div className="band abs ink" style={{ left: 0, right: 0, top: '31rem', height: '38rem' }} />
        {[32.6, 67.1].map((top) => <div key={top} className="trace abs gold" style={{ left: 0, right: 0, top: `${top}rem`, height: '.3rem' }} />)}
        <div className="word wide" style={at(0, 39.4, 21.2, { right: 0, display: 'flex', justifyContent: 'center', overflow: 'hidden', height: '22.8rem', color: 'var(--gold)' })}>
          {WORD.map((l, i) => <span key={i} className="letter" style={{ display: 'inline-block' }}>{l}</span>)}
        </div>
      </div>
    </Stage>
  );
}
