import { at, Fig, Line, Stage, useTimeline, up, away, type Timeline } from '../kit';

// Vertical scale: 24rem = $1.00M, so each drop is true to the figures.
const STEPS = [
  { label: 'Asking', value: '$28.50M', x: 9, y: 30 },
  { label: 'Ceiling', value: '$27.26M', x: 63, y: 59.76 },
  { label: 'Target', value: '$26.54M', x: 117, y: 77.04 },
];
const ZOOM = 1.95;
const pose = (i: number) => ({
  x: `${-(STEPS[i].x + 26 - 88.889) * ZOOM}rem`,
  y: `${-(STEPS[i].y - 4 - 50) * ZOOM}rem`,
  scale: ZOOM,
});

export function Scene7() {
  const root = useTimeline(5.75, (tl: Timeline) => {
    tl.fromTo('.world', { ...pose(0), scale: ZOOM * 1.12 }, { ...pose(0), duration: 0.8, ease: 'expo.out' }, 0);
    tl.fromTo('.n0', { yPercent: 115 }, { yPercent: 0, duration: 0.5, ease: 'expo.out' }, 0);
    tl.fromTo('.tread-0', { scaleX: 0 }, { scaleX: 1, duration: 0.45, ease: 'expo.out' }, 0);
    up(tl, '.k0', 0.25);
    tl.fromTo('.token', { x: 0, y: '-14rem', rotation: 45 }, { y: 0, duration: 0.45, ease: 'bounce.out' }, 0.3);
    [1, 2].forEach((i) => {
      const t = i === 1 ? 1.0 : 2.0;
      tl.fromTo(`.riser-${i}`, { scaleY: 0 }, { scaleY: 1, duration: 0.45, ease: 'power3.in' }, t);
      tl.to('.world', { ...pose(i), duration: 0.6, ease: 'expo.inOut' }, t);
      tl.to('.token', { x: `${STEPS[i].x - 9}rem`, rotation: 45 + i * 180, duration: 0.55, ease: 'power1.inOut' }, t);
      tl.to('.token', { y: `${STEPS[i].y - 30}rem`, duration: 0.55, ease: 'power3.in' }, t);
      tl.fromTo(`.tread-${i}`, { scaleX: 0 }, { scaleX: 1, duration: 0.4, ease: 'expo.out' }, t + 0.35);
      tl.fromTo(`.n${i}`, { yPercent: 115 }, { yPercent: 0, duration: 0.5, ease: 'expo.out' }, t + 0.45);
      up(tl, `.k${i}`, t + 0.6);
    });
    tl.to('.world', { x: 0, y: 0, scale: 1, duration: 0.7, ease: 'expo.inOut' }, 2.95);
    up(tl, '.below', 3.45, 0.5); up(tl, '.below2', 3.65);
    away(tl, '.below', 4.5); away(tl, '.below2', 4.5);
    tl.to('.token', { scale: 2.6, rotation: 585, duration: 0.5, ease: 'back.in(1.6)' }, 4.5);
  });
  return (
    <Stage root={root} z={60} className="ink">
      <div className="world fill">
        {STEPS.map((s, i) => (
          <div key={s.label}>
            <div className={`tread tread-${i}`} style={{ left: `${s.x}rem`, top: `${s.y}rem`, width: '52rem' }} />
            {i > 0 && <div className={`riser riser-${i}`} style={{ left: `${s.x - 1.1}rem`, top: `${STEPS[i - 1].y + 0.5}rem`, height: `${s.y - STEPS[i - 1].y}rem` }} />}
            <div style={at(s.x - 0.4, s.y - 10.7, 9.4, { overflow: 'hidden', height: '9.4rem', lineHeight: 1, color: i === 2 ? 'var(--gold)' : 'var(--cream)' })}><Fig className={`n${i}`}>{s.value}</Fig></div>
            <div className="say" style={at(s.x, s.y + 2, 4.2)}><Line name={`k${i}`}>{s.label}</Line></div>
          </div>
        ))}
        <div className="token abs gold" style={{ left: '56rem', top: '25.4rem', width: '3.2rem', height: '3.2rem' }} />
        <div className="wide" style={at(8.6, 69, 14)}><Line name="below">$1.96M</Line></div>
        <div className="say" style={at(9, 84.5, 5.2)}><Line name="below2">from asking to target</Line></div>
      </div>
    </Stage>
  );
}
