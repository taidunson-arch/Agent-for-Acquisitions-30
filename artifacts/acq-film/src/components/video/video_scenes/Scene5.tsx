import { at, Fig, Line, Stage, useTimeline, up, away } from '../kit';

const START = 34;
const POINT = 46; // rem per percentage point
const mark = (value: number) => (value - START) * POINT;
const tape = (value: number) => `${88.889 - mark(value)}rem`;
const TICKS = Array.from({ length: 111 }, (_, i) => i);

export function Scene5() {
  const root = useTimeline(5.75, (tl) => {
    tl.fromTo('.tick', { scaleY: 0 }, { scaleY: 1, duration: 0.4, ease: 'power3.out', stagger: { amount: 0.3, from: 30 } }, 0);
    tl.fromTo('.whole', { opacity: 0 }, { opacity: 1, duration: 0.25 }, 0.15);
    tl.fromTo('.run', { x: tape(36.6) }, { x: tape(38.5), duration: 0.9, ease: 'power3.inOut' }, 0.05);
    tl.fromTo('.needle', { scaleY: 0 }, { scaleY: 1, duration: 0.45, ease: 'expo.out' }, 0.1);
    up(tl, '.topic', 0.1);
    tl.fromTo('.flag', { scaleY: 0 }, { scaleY: 1, duration: 0.3, ease: 'back.out(2)' }, 0.92);
    up(tl, '.a', 0.9, 0.5); up(tl, '.al', 1.0);
    tl.to('.run', { x: tape(41.7), duration: 0.62, ease: 'power3.inOut' }, 1.9);
    tl.fromTo('.run', { filter: 'blur(0px)' }, { keyframes: { filter: ['blur(0px)', 'blur(9px)', 'blur(0px)'] }, duration: 0.62 }, 1.9);
    tl.fromTo('.flag2', { scaleY: 0 }, { scaleY: 1, duration: 0.3, ease: 'back.out(2)' }, 2.5);
    up(tl, '.b', 2.5, 0.5); up(tl, '.bl', 2.6);
    // Pull back until both readings share the frame, then measure between them.
    tl.to('.needle', { scaleY: 0, duration: 0.3, ease: 'power3.in' }, 2.95);
    tl.to('.run', { x: tape(40.1), duration: 0.55, ease: 'power3.inOut' }, 2.95);
    tl.to('.lens', { scale: 0.86, duration: 0.55, ease: 'power3.inOut' }, 2.95);
    tl.fromTo('.span', { scaleX: 0 }, { scaleX: 1, duration: 0.45, ease: 'expo.out' }, 3.4);
    up(tl, '.d', 3.45, 0.5);
    ['.a', '.al', '.topic', '.b', '.bl', '.d'].forEach((c, i) => away(tl, c, 4.35 + i * 0.03));
    tl.to('.lens', { opacity: 0, duration: 0.25 }, 4.45);
    tl.to('.band', { scaleY: 0.4 / 44, duration: 0.5, ease: 'expo.inOut' }, 4.48);
  });
  return (
    <Stage root={root} z={40} className="ink">
      <div className="band abs gold" style={{ left: 0, right: 0, top: '28rem', height: '44rem', overflow: 'hidden' }}>
        <div className="lens fill" style={{ transformOrigin: '50% 100%' }}>
          <div className="run abs" style={{ inset: 0, color: 'var(--ink)' }}>
            {TICKS.map((i) => {
              const h = i % 10 === 0 ? 17 : i % 5 === 0 ? 12 : 7;
              return <div key={i} className="tick abs ink" style={{ left: `${i * 4.6 - 0.2}rem`, bottom: 0, width: i % 10 === 0 ? '.6rem' : '.32rem', height: `${h}rem`, transformOrigin: '50% 100%' }} />;
            })}
            {Array.from({ length: 12 }, (_, i) => (
              <span key={i} className="whole wide abs" style={{ left: `${i * POINT + 1.4}rem`, bottom: '9rem', fontSize: '8.5rem' }}>{START + i}</span>
            ))}
            {[38.5, 41.7].map((v, i) => <div key={v} className={`${i ? 'flag2' : 'flag'} abs`} style={{ left: `${mark(v) - 0.6}rem`, bottom: 0, width: '1.2rem', height: '36rem', background: 'var(--ox)', transformOrigin: '50% 100%' }} />)}
            <div className="span abs" style={{ left: `${mark(38.5)}rem`, bottom: '34.8rem', width: `${3.2 * POINT}rem`, height: '1.2rem', background: 'var(--ox)', transformOrigin: '0 50%' }} />
          </div>
        </div>
      </div>
      <div className="needle abs" style={{ left: '88.55rem', top: '23rem', width: '.7rem', height: '54rem', background: 'var(--cream)' }} />
      <div className="say" style={at(9, 11, 6)}><Line name="topic">Operating expense ratio</Line></div>
      <div style={at(0, 6.5, 17, { left: 'auto', right: '8rem', display: 'flex', alignItems: 'flex-end', gap: '3rem' })}>
        <span className="body" style={{ fontSize: '4rem', paddingBottom: '2rem' }}><Line name="al">Memo</Line></span>
        <span style={{ overflow: 'hidden', height: '17rem', lineHeight: 1 }}><Fig className="a">38.5%</Fig></span>
      </div>
      <div style={at(0, 77.5, 17, { left: 'auto', right: '8rem', display: 'flex', alignItems: 'flex-end', gap: '3rem' })}>
        <span className="body" style={{ fontSize: '4rem', paddingBottom: '2rem' }}><Line name="bl">T-12</Line></span>
        <span style={{ overflow: 'hidden', height: '17rem', lineHeight: 1 }}><Fig className="b">41.7%</Fig></span>
      </div>
      <div className="wide" style={at(8.4, 78.5, 13, { color: 'var(--gold)' })}><Line name="d">+3.2 points</Line></div>
    </Stage>
  );
}
