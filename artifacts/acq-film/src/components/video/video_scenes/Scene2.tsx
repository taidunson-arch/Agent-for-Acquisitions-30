import { asset, at, Fig, Line, Stage, useTimeline, up, away } from '../kit';

export function Scene2() {
  const root = useTimeline(5.75, (tl) => {
    // Opens with the printed photo exactly filling the frame: the same picture shot 1 ends on.
    tl.fromTo('.page',
      { x: 0, y: '78.89rem', scale: 2.963, rotationY: 0, rotationX: 0, rotationZ: 0 },
      { x: '-43rem', y: 0, scale: 0.95, rotationY: 20, rotationX: 5, rotationZ: -2, duration: 1.3, ease: 'power3.inOut' }, 0);
    tl.to('.page', { rotationY: 10, rotationZ: -1, scale: 0.98, duration: 2.8, ease: 'sine.inOut' }, 1.3);
    tl.fromTo('.row i', { scaleX: 0 }, { scaleX: 0, duration: 0.01 }, 0);
    up(tl, '.l1', 0.8);
    tl.to('.r1 i', { scaleX: 1, duration: 0.35, ease: 'power3.out' }, 0.95);
    tl.fromTo('.ask', { x: '-34rem', scale: 0.3, opacity: 0 }, { x: 0, scale: 1, opacity: 1, duration: 0.7, ease: 'expo.out' }, 1.0);
    up(tl, '.l2', 2.2);
    tl.to('.r1 i', { scaleX: 0, transformOrigin: '100% 50%', duration: 0.3 }, 2.4);
    tl.to('.r2 i', { scaleX: 1, duration: 0.35, ease: 'power3.out' }, 2.45);
    tl.fromTo('.noi', { x: '36rem', y: '49rem', scale: 0.2, opacity: 0 }, { x: '70.5rem', y: '44rem', scale: 0.575, opacity: 1, duration: 0.7, ease: 'expo.out' }, 2.5);
    tl.to('.r3 i', { scaleX: 1, duration: 0.35, ease: 'power3.out' }, 3.45);
    away(tl, '.l1', 3.8); away(tl, '.l2', 3.95);
    tl.to('.ask', { y: '-12rem', opacity: 0, duration: 0.35, ease: 'power3.in' }, 3.85);
    // The paper passes the lens and becomes the next field. The figure stays.
    tl.to('.print', { opacity: 0, duration: 0.45 }, 4.15);
    tl.to('.page', { x: 0, y: 0, rotationY: 0, rotationX: 0, rotationZ: 0, scale: 3.3, duration: 0.9, ease: 'power3.inOut' }, 4.1);
    tl.to('.noi', { x: 0, y: 0, scale: 1, duration: 0.9, ease: 'power3.inOut' }, 4.1);
    tl.to('.noi', { color: 'hsl(40, 18%, 7%)', duration: 0.16 }, 4.5);
  });
  const row = (cls: string, top: number, label: string, value: string) => (
    <div className={`row ${cls}`} style={{ top: `${top}rem` }}>
      <i /><span className="body" style={{ fontSize: '3rem', fontWeight: 500 }}>{label}</span>
      <span className="body" style={{ fontSize: '3.9rem', fontWeight: 700 }}>{value}</span>
    </div>
  );
  return (
    <Stage root={root} z={20} className="ink">
      <div className="fill" style={{ perspective: '260rem' }}>
        <div className="page cream abs">
          <div className="print fill">
            <div className="photo" style={{ ...at(3, 3), width: '60rem', height: '33.75rem', backgroundImage: `url(${asset('images/facade-wide.jpg')})` }} />
            <div className="mono" style={at(3, 40, 2.3, { letterSpacing: '.04em' })}>Offering memorandum</div>
            <div className="say" style={at(3, 44, 5.4, { fontStyle: 'normal' })}>The Veranda at North Hills</div>
            {row('r1', 56, 'Asking price', '$28.50M')}
            {row('r2', 64.4, 'Net operating income', '$1,842,000')}
            {row('r3', 72.8, 'Expense ratio', '38.5%')}
          </div>
        </div>
      </div>
      <div className="say" style={at(86, 18, 5)}><Line name="l1">The broker is asking</Line></div>
      <div className="ask" style={at(84.5, 26, 17, { transformOrigin: '0 50%' })}><Fig>$28.50M</Fig></div>
      <div className="say" style={at(86, 51, 5)}><Line name="l2">on the strength of this NOI</Line></div>
      <div className="noi" style={at(14.5, 15, 24, { transformOrigin: '0 0' })}><Fig>$1,842,000</Fig></div>
    </Stage>
  );
}
