import { asset, at, away, Brand, draw, Fig, Line, Ribbon, Stage, Tag, up, useTimeline } from '../kit';

/** Shot 1. The building stands in front of what it will sell for. */
export function Scene1() {
  const root = useTimeline(5.5, (tl) => {
    tl.fromTo('.price .c', { yPercent: (i) => (i % 2 ? 26 : -26) }, { yPercent: 0, duration: 0.5, ease: 'back.out(2)', stagger: 0.03 }, 0);
    tl.fromTo('.model', { y: '26rem', scale: 0.92 }, { y: 0, scale: 1, duration: 0.85, ease: 'expo.out' }, 0);
    up(tl, '.l1', 0.05, 0.5);
    up(tl, '.l2', 1.2);
    up(tl, '.l3', 2.4);
    up(tl, '.l4', 2.6);
    draw(tl, 'r1', 2.4, 1.5);
    tl.fromTo('.world', { scale: 1.05 }, { scale: 1, duration: 4, ease: 'none' }, 0);
    // The model walks to the exact spot where shot 2 picks it up.
    ['.l1', '.l2', '.l3', '.l4'].forEach((l, i) => away(tl, l, 3.95 + i * 0.05));
    tl.to('.price .c', { yPercent: -190, duration: 0.45, ease: 'power3.in', stagger: 0.02 }, 4.0);
    tl.to('.r1 path', { strokeDashoffset: -1, duration: 0.6, ease: 'power2.in' }, 4.1);
    tl.to('.model', { x: '-33.811rem', y: '-9rem', scale: 0.963, duration: 0.75, ease: 'power3.inOut' }, 4.05);
    tl.to('.top', { opacity: 0, duration: 0.3 }, 4.4);
  });
  return (
    <Stage root={root} z={1} className="s1">
      <div className="fill" style={{ background: 'var(--cream)' }} />
      <div className="fill world">
        <div className="price" style={at(8.9, 12.5, 23.2, { color: 'var(--ox)', overflow: 'visible' })}><Fig>$60,019,135</Fig></div>
        <div className="model" style={{ left: '68.7rem', top: '5rem', width: '108rem', height: '108rem' }}>
          <img src={asset('images/model.png')} alt="" />
        </div>
        <Ribbon name="r1" d="M182 74 C176 98 140 97 108 96 S46 90 -6 95" />
        <div className="say" style={at(9, 43, 10)}><Line name="l1">Year five.</Line></div>
        <div className="say" style={at(9, 55, 7.6)}><Line name="l2">The building sells.</Line></div>
        <div className="say" style={at(9, 69, 7.6, { color: 'var(--ox)' })}><Line name="l3">Now read the</Line></div>
        <div className="say" style={at(9, 77.6, 7.6, { color: 'var(--ox)' })}><Line name="l4">deal backwards.</Line></div>
      </div>
      <div className="fill top">
        <Brand style={at(9, 6, 4.4)} />
        <Tag style={{ right: '9rem', top: '7rem' }} />
      </div>
    </Stage>
  );
}
