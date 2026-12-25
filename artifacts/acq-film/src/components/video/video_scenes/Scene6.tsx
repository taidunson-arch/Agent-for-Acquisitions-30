import { ArrowRight, ScanSearch } from 'lucide-react';
import { at, Line, Stage, useTimeline, up, away } from '../kit';

const FINDINGS = [
  { title: 'NOI does not reconcile', top: 19, cites: [['Memo', '$1,842,000'], ['T-12', '$1,703,180']] },
  { title: 'Expenses run higher in the T-12', top: 51, cites: [['Memo', '38.5%'], ['T-12', '41.7%']] },
];
const SOURCES = [
  { title: 'Offering memorandum', top: 19, rows: [['Net operating income', '$1,842,000'], ['Expense ratio', '38.5%']] },
  { title: 'T-12 operating statement', top: 51, rows: [['Net operating income', '$1,703,180'], ['Expense ratio', '41.7%']] },
];
// Finding f, citation c points at source c, row f.
const LINKS = [0, 1].flatMap((f) => [0, 1].map((c) => {
  const from = FINDINGS[f].top + 13.4 + c * 8.8;
  const to = SOURCES[c].top + 14.6 + f * 7.6;
  return { id: `${f}${c}`, d: `M84 ${from} C 95 ${from}, 93 ${to}, 104 ${to}`, from, to };
}));

export function Scene6() {
  const root = useTimeline(8.25, (tl) => {
    // The tape is now a hairline. It parts into the panel's two gold edges.
    tl.fromTo('.edge-a', { y: '43rem', scaleX: 1.1 }, { y: 0, scaleX: 1, duration: 0.75, ease: 'expo.inOut' }, 0);
    tl.fromTo('.edge-b', { y: '-43rem', scaleX: 1.1 }, { y: 0, scaleX: 1, duration: 0.75, ease: 'expo.inOut' }, 0);
    tl.fromTo('.sheet', { clipPath: 'inset(50% 0% 50% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.75, ease: 'expo.inOut' }, 0);
    tl.fromTo('.source', { y: '5rem', opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, ease: 'expo.out', stagger: 0.12 }, 0.6);
    tl.fromTo('.typed', { clipPath: 'inset(0% 100% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.75, ease: 'steps(41)' }, 0.6);
    tl.to('.press', { scale: 0.94, duration: 0.09, yoyo: true, repeat: 1 }, 1.38);
    tl.fromTo('.press-gold', { opacity: 0 }, { opacity: 1, duration: 0.1 }, 1.42);
    tl.fromTo('.scan', { y: 0, opacity: 0 }, { opacity: 1, duration: 0.05 }, 1.45);
    tl.to('.scan', { y: '62rem', duration: 0.6, ease: 'power1.inOut' }, 1.48);
    tl.to('.scan', { opacity: 0, duration: 0.1 }, 2.02);
    up(tl, '.wait', 1.42, 0.4); away(tl, '.wait', 1.85);
    tl.set('.row i', { scaleX: 0 }, 0);
    tl.fromTo('.link', { strokeDashoffset: 1 }, { strokeDashoffset: 1, duration: 0.01 }, 0);
    tl.fromTo('.dot', { scale: 0, transformOrigin: '50% 50%' }, { scale: 0, duration: 0.01 }, 0);
    [2.1, 3.15].forEach((t, f) => {
      up(tl, `.f${f}`, t);
      tl.fromTo(`.cite-${f}`, { x: '-4rem', opacity: 0 }, { x: 0, opacity: 1, duration: 0.4, ease: 'expo.out', stagger: 0.22 }, t + 0.15);
      [0, 1].forEach((c) => {
        const s = t + 0.32 + c * 0.22;
        tl.to(`.from-${f}${c}`, { scale: 1, duration: 0.2, ease: 'back.out(2)' }, s);
        tl.to(`.link-${f}${c}`, { strokeDashoffset: 0, duration: 0.35, ease: 'power2.inOut' }, s + 0.05);
        tl.to(`.to-${f}${c}`, { scale: 1, duration: 0.2, ease: 'back.out(2)' }, s + 0.35);
        tl.to(`.hit-${c}${f} i`, { scaleX: 1, duration: 0.3, ease: 'power3.out' }, s + 0.35);
      });
    });
    // Request for proof
    tl.to('.panel', { scale: 0.9, y: '-9rem', duration: 0.8, ease: 'expo.inOut' }, 4.72);
    tl.fromTo('.request', { y: '50rem' }, { y: 0, duration: 0.65, ease: 'expo.out' }, 4.97);
    up(tl, '.q0', 5.05); up(tl, '.q1', 5.2); up(tl, '.q2', 5.5); up(tl, '.q3', 5.85);
    ['.q0', '.q1', '.q2', '.q3'].forEach((c, i) => away(tl, c, 6.95 + i * 0.05));
    tl.to('.request', { y: '-52rem', duration: 0.44, ease: 'power2.in' }, 7.06);
  });
  return (
    <Stage root={root} z={50} className="ink">
      <div className="panel abs">
        <div className="sheet fill cream">
          <div style={at(5, 4.4, 2.9, { display: 'flex', alignItems: 'center', gap: '1.4rem', height: '7.4rem' })}>
            <ScanSearch style={{ width: '5rem', height: '5rem', color: 'var(--ox)' }} strokeWidth={1.8} />
            <span className="body" style={{ fontWeight: 700, fontSize: '3.2rem' }}>Deal analyst</span>
          </div>
          <div className="box body" style={{ left: '34rem', top: '4.4rem', width: '25rem', height: '7.4rem', fontWeight: 500 }}>Source check</div>
          <div className="box body" style={{ left: '61rem', top: '4.4rem', width: '64rem', height: '7.4rem', fontWeight: 500 }}><span className="typed">Which broker claims need verification?</span></div>
          <div className="press abs ink" style={{ left: '127rem', top: '4.4rem', width: '29.5rem', height: '7.4rem', color: 'var(--cream)' }}>
            <div className="press-gold fill" style={{ background: 'var(--gold-deep)' }} />
            <div className="fill body" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '1rem', fontSize: '2.8rem' }}>Run AI review <ArrowRight style={{ width: '3rem', height: '3rem' }} /></div>
          </div>
          <div className="abs ink" style={{ left: '5rem', right: '5.2rem', top: '15rem', height: '.15rem' }} />
          <div className="say" style={at(5, 20, 5.4)}><Line name="wait">Matching findings to sources…</Line></div>
          {FINDINGS.map((f, i) => (
            <div key={f.title}>
              <div className="body" style={at(5, f.top + 1, 5, { fontWeight: 700, fontStretch: '95%' })}><Line name={`f${i}`}>{f.title}</Line></div>
              {f.cites.map(([source, value], c) => (
                <div key={source} className={`cite cite-${i}`} style={{ top: `${f.top + 9.5 + c * 8.8}rem` }}>
                  <span className="body" style={{ fontSize: '3.2rem', fontWeight: 500, color: 'var(--muted)' }}>{source}</span>
                  <span className="body" style={{ fontSize: '4.6rem', fontWeight: 700 }}>{value}</span>
                </div>
              ))}
            </div>
          ))}
          {SOURCES.map((s, c) => (
            <div key={s.title} className="source" style={{ top: `${s.top}rem` }}>
              <div className="say" style={at(2, 2.6, 4.2, { fontStyle: 'normal' })}>{s.title}</div>
              {s.rows.map(([label, value], r) => (
                <div key={label} className={`row hit-${c}${r}`} style={{ top: `${10.8 + r * 7.6}rem` }}>
                  <i /><span className="body" style={{ fontWeight: 500, fontSize: '2.7rem' }}>{label}</span><span className="body" style={{ fontWeight: 700 }}>{value}</span>
                </div>
              ))}
            </div>
          ))}
          <div className="scan abs gold" style={{ left: '101rem', top: '18.5rem', width: '58.5rem', height: '.6rem' }} />
          <svg className="fill" viewBox="0 0 161.778 86" width="100%" height="100%" fill="none">
            {LINKS.map((l) => (
              <g key={l.id}>
                <path className={`link link-${l.id}`} d={l.d} pathLength={1} strokeDasharray="1 1" stroke="var(--gold-deep)" strokeWidth=".45" />
                <circle className={`dot from-${l.id}`} cx="84" cy={l.from} r="1" fill="var(--gold-deep)" />
                <circle className={`dot to-${l.id}`} cx="104" cy={l.to} r="1" fill="var(--gold-deep)" />
              </g>
            ))}
          </svg>
        </div>
        <div className="edge-a abs gold" style={{ left: 0, right: 0, top: '-.2rem', height: '.4rem' }} />
        <div className="edge-b abs gold" style={{ left: 0, right: 0, bottom: '-.2rem', height: '.4rem' }} />
      </div>
      <div className="request abs ink" style={{ left: 0, right: 0, top: '52rem', height: '102rem', borderTop: '.6rem solid var(--gold)' }}>
        <div className="say" style={at(9, 5, 5.2, { color: 'var(--gold)' })}><Line name="q0">Next</Line></div>
        <div className="body" style={at(9, 12.5, 8.8, { fontWeight: 700, lineHeight: 1.1, letterSpacing: '-.02em' })}>
          <Line name="q1">Request line-item evidence</Line><br /><Line name="q2">for the broker’s adjustments</Line><br /><Line name="q3">before LOI.</Line>
        </div>
      </div>
    </Stage>
  );
}
