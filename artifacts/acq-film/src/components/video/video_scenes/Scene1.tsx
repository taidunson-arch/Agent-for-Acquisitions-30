import { asset, at, Brand, Line, Stage, useTimeline, up, away } from '../kit';

const FACADE = `url(${asset('images/facade-wide.jpg')})`;
const FRAGMENTS = [
  { image: 'breezeway', position: '16% 60%' },
  { image: 'balcony', position: '30% 20%' },
  { image: 'balcony', position: '52% 50%' },
  { image: 'breezeway', position: '52% 30%' },
  { image: 'balcony', position: '78% 80%' },
];

export function Scene1() {
  const root = useTimeline(5.75, (tl) => {
    tl.fromTo('.world', { scale: 1.08 }, { scale: 1, duration: 5, ease: 'sine.inOut' }, 0);
    // Centre bay is already standing on the first frame.
    tl.fromTo('.bay-2 .crop', { scale: 1.12 }, { scale: 1, duration: 1.6, ease: 'expo.out' }, 0);
    [[1, 0.5, 98], [3, 0.95, -98], [0, 1.3, -98], [4, 1.6, 98]].forEach(([bay, time, from]) => {
      tl.fromTo(`.bay-${bay}`, { yPercent: from }, { yPercent: 0, duration: 0.42, ease: 'back.out(1.3)' }, time);
    });
    [2, 1, 3, 0, 4].forEach((bay, i) => {
      tl.fromTo(`.bay-${bay} .slice`, { yPercent: i % 2 ? -101 : 101 }, { yPercent: 0, duration: 0.5, ease: 'power4.inOut' }, 1.95 + i * 0.12);
    });
    tl.fromTo('.shade', { opacity: 0 }, { opacity: 1, duration: 0.6 }, 0.4);
    up(tl, '.t1', 0.5); up(tl, '.t2', 0.95, 0.75);
    up(tl, '.s1', 2.9); up(tl, '.s2', 3.4);
    away(tl, '.s2', 4.15); away(tl, '.s1', 4.2); away(tl, '.t2', 4.3); away(tl, '.t1', 4.38);
    tl.to('.shade', { opacity: 0, duration: 0.6 }, 4.3);
    tl.to('.mast', { opacity: 0, y: '-3rem', duration: 0.4, ease: 'power2.in' }, 4.4);
  });
  return (
    <Stage root={root} z={10} className="ink">
      <div className="world fill">
        {FRAGMENTS.map(({ image, position }, i) => (
          <div key={i} className={`bay-${i}`} style={{ position: 'absolute', top: 0, height: '100%', left: `${i * 20}%`, width: '20.05%', overflow: 'hidden' }}>
            <div className="crop photo fill" style={{ backgroundImage: `url(${asset(`images/${image}.jpg`)})`, backgroundPosition: position }} />
            <div className="slice fill" style={{ overflow: 'hidden' }}>
              <div className="photo" style={{ position: 'absolute', top: 0, height: '100%', width: '177.778rem', left: `${-i * 35.5556}rem`, backgroundImage: FACADE }} />
            </div>
          </div>
        ))}
      </div>
      <div className="shade fill" style={{ background: 'linear-gradient(to bottom, hsl(40 18% 7% / .62) 0%, transparent 24%, transparent 45%, hsl(40 18% 7% / .92) 88%)' }} />
      <div className="mast" style={at(9, 8, 5.4, { right: '9rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' })}>
        <Brand />
        <span className="body" style={{ fontSize: '3.2rem', fontWeight: 500 }}>Agent for Acquisitions 3.0</span>
      </div>
      <div className="wide" style={at(8.4, 66, 17.2)}>
        <Line name="t1">THE</Line>{' '}<Line name="t2">VERANDA</Line>
      </div>
      <div className="say" style={at(9, 85.5, 6)}><Line name="s1">at North Hills</Line></div>
      <div className="body" style={at(0, 87, 3.8, { left: 'auto', right: '9rem', fontWeight: 500 })}><Line name="s2">168 units, Raleigh, NC</Line></div>
    </Stage>
  );
}
