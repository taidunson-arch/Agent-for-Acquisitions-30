import { at, away, draw, Fig, Line, Ribbon, Stage, Tag, up, useTimeline } from '../kit';

const SHEETS = [
  { name: 'Offering memo', rent: '$1,712', left: 10, rot: -3 },
  { name: 'Rent roll', rent: '$1,640', left: 63, rot: 2 },
  { name: 'T-12', rent: '$1,640', left: 118, rot: -2.5 },
];
const WEAVE = 'M-4 70 C6 64 12 70 20 76 S42 88 54 76 S64 66 73 76 S96 90 107 76 S118 66 128 76 S150 88 162 76 S174 68 182 72';
const FLAT = 'M-4 50 C6 50 12 50 20 50 S42 50 54 50 S64 50 73 50 S96 50 107 50 S118 50 128 50 S150 50 162 50 S174 50 182 50';

/** Shot 6. One ribbon stitched through the same rent in three sources. */
export function Scene6() {
  const root = useTimeline(5.5, (tl) => {
    SHEETS.forEach((s, i) => {
      tl.fromTo(`.p${i}`, { y: '-26rem', scale: 1.5, rotation: s.rot * -3, opacity: 0 }, { y: 0, scale: 1, rotation: s.rot, opacity: 1, duration: 0.5, ease: 'expo.out' }, 0.1 + i * 0.35);
    });
    up(tl, '.a', 0.2);
    draw(tl, 'stitch', 1.15, 1.15, 'power1.inOut');
    // The wrong rent pulls loose.
    tl.to('.p0', { rotation: -9, y: '4rem', duration: 0.5, ease: 'back.out(3)' }, 2.4);
    tl.to('.p0 .amt', { color: 'var(--ox-lit)', duration: 0.1 }, 2.4);
    tl.fromTo('.strike', { scaleX: 0 }, { scaleX: 1, duration: 0.3, ease: 'power3.out' }, 2.7);
    away(tl, '.a', 2.15);
    up(tl, '.b', 2.45, 0.45);
    tl.fromTo('.ok', { scaleX: 0 }, { scaleX: 1, duration: 0.4, ease: 'expo.out', stagger: 0.25 }, 3.3);
    away(tl, '.b', 4.2);
    SHEETS.forEach((_, i) => {
      tl.to(`.p${i}`, { y: '95rem', rotation: `+=${8 - i * 7}`, duration: 0.6, ease: 'power3.in' }, 4.15 + i * 0.07);
    });
    tl.to('.stitch path', { attr: { d: FLAT }, duration: 0.55, ease: 'power3.inOut' }, 4.25);
  });
  return (
    <Stage root={root} z={5} className="s6">
      <div className="fill" style={{ background: 'var(--ink)', color: 'var(--cream)' }}>
        <div className="say" style={at(8, 6, 12)}><Line name="a">Can you prove it?</Line></div>
        <div className="say" style={at(8, 6, 12)}><Line name="b">One of these disagrees.</Line></div>
        {SHEETS.map(({ name, rent, left }, i) => (
          <div key={name} className={`sheet p${i}`} style={{ left: `${left}rem`, transformOrigin: '50% 52rem' }}>
            <div className="say" style={at(4, 5, 6.6)}>{name}</div>
            <div className="body" style={at(4.2, 17, 3.2)}>Average rent per month</div>
            <div className="amt" style={at(3.4, 24.5, 12.4)}><Fig>{rent}</Fig></div>
            {i === 0
              ? <div className="abs strike" style={{ left: '3rem', top: '30.4rem', width: '48rem', height: '1.1rem', background: 'var(--ox)', transformOrigin: '0 50%' }} />
              : <div className="abs ok" style={{ left: '4rem', top: '38.5rem', width: '46rem', height: '1.3rem', background: 'var(--gold)', transformOrigin: '0 50%' }} />}
            <i className="hole" style={{ left: '10rem', top: '50rem' }} /><i className="hole" style={{ left: '44rem', top: '50rem' }} />
          </div>
        ))}
        <Ribbon name="stitch" d={WEAVE} />
        <Tag style={{ right: '8rem', top: '7rem', color: 'hsl(42 47% 90% / .8)' }} />
      </div>
    </Stage>
  );
}
