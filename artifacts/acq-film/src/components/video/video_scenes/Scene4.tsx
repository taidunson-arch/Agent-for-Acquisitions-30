import { at, Fig, Line, Stage, useTimeline, up, away } from '../kit';

// Bars start at zero. 72rem = $1,842,000, so $1,703,180 = 66.57rem and the gap = 5.43rem.
const GAP = 5.43;
const T12 = 66.57;

export function Scene4() {
  const root = useTimeline(8.25, (tl) => {
    tl.fromTo('.num', { scale: 0.82 }, { scale: 1, duration: 1, ease: 'expo.out' }, 0.1);
    up(tl, '.cap1', 0.95); up(tl, '.cap2', 1.3);
    away(tl, '.cap1', 2.1); away(tl, '.cap2', 2.15);
    // The whole gold screen turns out to be the top slice of one bar.
    tl.fromTo('.slice', { x: 0, y: 0, scaleX: 1, scaleY: 1 }, { x: '10rem', y: '18rem', scaleX: 24 / 177.778, scaleY: GAP / 100, duration: 0.85, ease: 'expo.inOut' }, 2.2);
    tl.to('.num', { x: '63.5rem', y: '-14.5rem', scale: 0.6, duration: 0.85, ease: 'expo.inOut' }, 2.2);
    tl.to('.num', { color: 'hsl(41, 50%, 50%)', duration: 0.2 }, 2.55);
    tl.fromTo('.bar', { scaleY: 0 }, { scaleY: 1, duration: 0.7, ease: 'expo.out', stagger: 0.12 }, 2.65);
    tl.fromTo('.bar-copy', { opacity: 0 }, { opacity: 1, duration: 0.3, stagger: 0.15 }, 3.1);
    tl.fromTo('.lead', { scaleX: 0 }, { scaleX: 1, duration: 0.4, ease: 'power3.out' }, 3.45);
    up(tl, '.pct', 3.95); 
    tl.fromTo('.missing', { opacity: 0, scale: 1.25 }, { opacity: 1, scale: 1, duration: 0.35, ease: 'back.out(1.6)' }, 5.0);
    up(tl, '.not', 5.0);
    up(tl, '.note', 5.5);
    away(tl, '.note', 6.4); away(tl, '.not', 6.45); away(tl, '.pct', 6.5);
    tl.to('.num', { opacity: 0, y: '-26rem', duration: 0.35, ease: 'power3.in' }, 6.5);
    tl.to('.lead, .missing', { opacity: 0, duration: 0.2 }, 6.5);
    tl.to('.bar', { y: '75rem', duration: 0.5, ease: 'power3.in', stagger: 0.08 }, 6.6);
    tl.to('.slice', { x: 0, y: '28rem', scaleX: 1, scaleY: 0.44, duration: 0.75, ease: 'expo.inOut' }, 6.72);
  });
  const bar = (left: number, name: string, value: string) => (
    <div className="bar abs cream" style={{ left: `${left}rem`, top: `${18 + GAP}rem`, width: '24rem', height: `${T12}rem`, transformOrigin: '50% 100%' }}>
      <div className="bar-copy" style={at(1.8, 54.5)}>
        <div className="body" style={{ fontSize: '3.2rem', fontWeight: 500, color: 'var(--muted)' }}>{name}</div>
        <div className="body" style={{ fontSize: '4rem', fontWeight: 700, marginTop: '.8rem' }}>{value}</div>
      </div>
    </div>
  );
  return (
    <Stage root={root} z={25} className="ink">
      {bar(10, 'Memo', '$1,842,000')}
      {bar(38, 'T-12', '$1,703,180')}
      <div className="slice fill gold" style={{ transformOrigin: '0 0' }} />
      <div className="missing abs" style={{ left: '38rem', top: '18rem', width: '24rem', height: `${GAP - 0.3}rem`, border: '.3rem dashed var(--gold)' }} />
      <div className="lead abs gold" style={{ left: '34rem', top: `${18 + GAP / 2 - 0.12}rem`, width: '37rem', height: '.24rem', transformOrigin: '0 50%' }} />
      <div className="num" style={at(8.5, 31, 31, { color: 'var(--ink)', transformOrigin: '0 50%', width: 'max-content', height: '31rem', lineHeight: 1 })}><Fig>$138,820</Fig></div>
      <div className="say" style={at(10.5, 66, 7, { color: 'var(--ink)' })}>
        <Line name="cap1">of NOI in the memo</Line>{' '}<Line name="cap2">that the T-12 does not show.</Line>
      </div>
      <div className="wide" style={at(74, 44, 6.1)}><Line name="pct">7.5% of the memo’s NOI</Line></div>
      <div className="say" style={at(74, 55, 7)}><Line name="not">is missing from the books.</Line></div>
      <div className="body" style={at(74, 86, 3.1, { fontWeight: 500, color: 'var(--stone)' })}><Line name="note">Bars drawn to scale from zero.</Line></div>
    </Stage>
  );
}
