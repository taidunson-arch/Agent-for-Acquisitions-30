import gsap from 'gsap';
import { at, Fig, Line, Odometer, Stage, useTimeline, up } from '../kit';

export function Scene3() {
  const root = useTimeline(5.75, (tl) => {
    up(tl, '.l1', 0.05);
    tl.fromTo('.rule', { scaleX: 0 }, { scaleX: 1, duration: 0.6, ease: 'expo.inOut' }, 0.15);
    up(tl, '.l2', 0.6);
    up(tl, '.second', 0.95, 0.5);
    gsap.utils.toArray<HTMLElement>('.strip').reverse().forEach((strip, i) => {
      const steps = Number(strip.dataset.steps);
      tl.fromTo(strip, { yPercent: 0 }, { yPercent: (-100 * steps) / (steps + 1), duration: 0.95, ease: 'power3.inOut' }, 1.4 + i * 0.13);
    });
    tl.to('.changed', { color: 'hsl(4, 51%, 33%)', duration: 0.12, stagger: 0.07 }, 2.95);
    ['.c1', '.c2', '.c3'].forEach((c, i) => up(tl, c, 3.2 + i * 0.27, 0.45));
    // Pressure on the seam, then the page tears along it exactly on the cut.
    tl.to('.rule', { backgroundColor: 'hsl(41, 50%, 50%)', scaleY: 5, duration: 0.85, ease: 'power2.in' }, 4.15);
    tl.to('.top .copy', { y: '-1.6rem', duration: 0.85, ease: 'power2.in' }, 4.15);
    tl.to('.bottom .copy', { y: '1.6rem', duration: 0.85, ease: 'power2.in' }, 4.15);
    tl.to('.top', { yPercent: -104, duration: 0.62, ease: 'power3.in' }, 4.97);
    tl.to('.bottom', { yPercent: 104, duration: 0.62, ease: 'power3.in' }, 4.97);
  });
  const half = { left: 0, right: 0, height: '50.05rem', overflow: 'hidden' } as const;
  const rule = { position: 'absolute', left: 0, right: 0, height: '.3rem', background: 'var(--ink)' } as const;
  return (
    <Stage root={root} z={30}>
      <div className="top abs cream" style={{ ...half, top: 0 }}>
        <div className="copy fill">
          <div className="say" style={at(16, 7.5, 5)}><Line name="l1">The memo says</Line></div>
          <div style={at(14.5, 15, 24)}><Fig>$1,842,000</Fig></div>
        </div>
        <div className="rule" style={{ ...rule, bottom: 0, transformOrigin: '50% 100%' }} />
      </div>
      <div className="bottom abs cream" style={{ ...half, bottom: 0 }}>
        <div className="copy fill">
          <div className="say" style={at(16, 5, 5)}><Line name="l2">The trailing twelve months say</Line></div>
          <div style={at(14.5, 12.5, 24, { overflow: 'hidden', lineHeight: 1 })}>
            <div className="second"><Odometer from="$1,842,000" to="$1,703,180" /></div>
          </div>
          <div className="body" style={at(16, 39.5, 3.9, { fontWeight: 500, display: 'flex', gap: '1.6rem' })}>
            <Line name="c1">Same property.</Line><Line name="c2">Same line.</Line><Line name="c3">Two answers.</Line>
          </div>
        </div>
        <div className="rule" style={{ ...rule, top: 0, transformOrigin: '50% 0' }} />
      </div>
    </Stage>
  );
}
