import { asset, at, Line, Stage, up, useTimeline } from '../kit';

/** Shot 8. Every loose length of ribbon, tied. */
export function Scene8() {
  const root = useTimeline(5.55, (tl) => {
    tl.fromTo('.open', { clipPath: 'circle(0% at 74.4% 50%)' }, { clipPath: 'circle(100% at 74.4% 50%)', duration: 0.55, ease: 'power2.inOut' }, 0);
    tl.fromTo('.photo', { scale: 1.55 }, { scale: 1.03, duration: 1.2, ease: 'expo.out' }, 0.05);
    tl.to('.photo', { scale: 1, duration: 3.5, ease: 'none' }, 1.25);
    tl.fromTo('.name span', { yPercent: 120 }, { yPercent: 0, duration: 0.55, ease: 'expo.out', stagger: 0.035 }, 0.25);
    up(tl, '.b', 0.9, 0.5);
    up(tl, '.c1', 1.5, 0.5);
    up(tl, '.c2', 1.65, 0.5);
    up(tl, '.d', 2.4, 0.5);
    tl.to('.sheetup', { yPercent: -101, duration: 0.65, ease: 'power3.inOut' }, 4.8);
  });
  return (
    <Stage root={root} z={8} className="s8">
      <div className="fill sheetup"><div className="fill open" style={{ background: 'hsl(39 33% 86%)' }}>
        <div className="photo" style={{ backgroundImage: `url(${asset('images/file.jpg')})`, transformOrigin: '64% 50%' }} />
        <div className="wide name" style={at(7.4, 17, 17.4, { display: 'flex', overflow: 'hidden', padding: '1rem 0', letterSpacing: '-.05em' })}>
          {[...'ACQ/4.0'].map((c, i) => <span key={i} style={{ color: i > 2 ? 'var(--ox)' : undefined }}>{c}</span>)}
        </div>
        <div className="body" style={at(8.4, 38.5, 4.6)}><Line name="b">Agent for Acquisitions 4.0</Line></div>
        <div className="say" style={at(8.2, 56, 10)}><Line name="c1">Know the most</Line></div>
        <div className="say" style={at(8.2, 66.5, 10)}><Line name="c2">you can pay.</Line></div>
        <div className="body" style={at(8.4, 86, 3.2)}><Line name="d">Excel model. IC memo. Letter of intent.</Line></div>
      </div></div>
    </Stage>
  );
}
