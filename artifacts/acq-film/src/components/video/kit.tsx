import { useContext, useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { motion } from 'framer-motion';
import gsap from 'gsap';
import { VideoPausedContext } from '@/lib/video';

// Follow wall-clock time after a slow frame so scenes never drift off the
// scene clock or the soundtrack.
gsap.ticker.lagSmoothing(0);

export type Timeline = gsap.core.Timeline;
export const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`;

/**
 * One GSAP timeline per scene. It freezes with the scene clock. `clearAt` hides
 * the scene once its handoff is over, so it can never cover a later one.
 */
export function useTimeline(clearAt: number, build: (tl: Timeline) => void): RefObject<HTMLElement | null> {
  const root = useRef<HTMLElement | null>(null);
  const timeline = useRef<Timeline | null>(null);
  const buildRef = useRef(build);
  const paused = useContext(VideoPausedContext);

  useLayoutEffect(() => {
    const ctx = gsap.context(() => {
      const tl = gsap.timeline();
      buildRef.current(tl);
      tl.set(root.current, { visibility: 'hidden' }, clearAt);
      timeline.current = tl;
    }, root);
    return () => ctx.revert();
  }, [clearAt]);

  useEffect(() => {
    timeline.current?.paused(paused);
  }, [paused]);

  return root;
}

/**
 * Scene root. On exit it stays mounted for `hold` seconds while its timeline
 * keeps running, so moves can carry across the cut. `z` decides who is in front.
 */
export function Stage({ root, z, hold = 0.8, className = '', children }: {
  root: RefObject<HTMLElement | null>;
  z: number;
  hold?: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <motion.section
      ref={root}
      className={`stage ${className}`}
      style={{ zIndex: z }}
      initial={{ opacity: 1 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0.99, transition: { duration: hold } }}
    >
      {children}
    </motion.section>
  );
}

/** Absolute position in frame units (1rem = 1% of frame height). */
export function at(left: number, top: number, size?: number, extra?: CSSProperties): CSSProperties {
  return { position: 'absolute', left: `${left}rem`, top: `${top}rem`, fontSize: size ? `${size}rem` : undefined, ...extra };
}

/** Text behind a mask. Animate the named inner span. */
export function Line({ name, children }: { name: string; children: ReactNode }) {
  return <span className="mask"><span className={name}>{children}</span></span>;
}

const cell = (char: string) => (/[.,]/.test(char) ? 'c p' : /[A-Z%]/.test(char) ? 'c u' : 'c');

export function Fig({ children, className = '', style }: { children: string; className?: string; style?: CSSProperties }) {
  return (
    <span className={`fig ${className}`} style={style}>
      {[...children].map((char, i) => <span key={i} className={cell(char)}>{char}</span>)}
    </span>
  );
}

/** Rolls each digit of `from` downward until it reads `to` (same length). */
export function Odometer({ from, to, style }: { from: string; to: string; style?: CSSProperties }) {
  return (
    <span className="fig" style={style}>
      {[...to].map((char, i) => {
        const start = Number(from[i]);
        if (Number.isNaN(start) || char === from[i]) return <span key={i} className={cell(char)}>{char}</span>;
        const steps = (start - Number(char) + 10) % 10;
        return (
          <span key={i} className="c roll changed">
            <span className="strip" data-steps={steps}>
              {Array.from({ length: steps + 1 }, (_, n) => <b key={n}>{(start - n + 10) % 10}</b>)}
            </span>
          </span>
        );
      })}
    </span>
  );
}

export function Brand({ style }: { style?: CSSProperties }) {
  return <span className="brand wide" style={style}><i /><span>ACQ<em>/3.0</em></span></span>;
}

const ROSETTE = [
  { r: 30, amp: 7, lobes: 12, count: 10 },
  { r: 43, amp: 5, lobes: 24, count: 8 },
].flatMap(({ r, amp, lobes, count }) =>
  Array.from({ length: count }, (_, k) => {
    const phase = (k / count) * Math.PI * 2;
    const points = Array.from({ length: 481 }, (_, n) => {
      const a = (n / 480) * Math.PI * 2;
      const radius = r + amp * Math.sin(a * lobes + phase);
      return `${(50 + radius * Math.cos(a)).toFixed(2)} ${(50 + radius * Math.sin(a)).toFixed(2)}`;
    });
    return `M${points.join('L')}Z`;
  }),
);

export function Rosette({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg className={className} style={style} viewBox="0 0 100 100" fill="none" stroke="var(--gold-deep)" strokeWidth=".13">
      {ROSETTE.map((d, i) => <path key={i} d={d} />)}
      {[21.5, 22.3, 48.6, 49.4].map((r) => <circle key={r} cx="50" cy="50" r={r} strokeWidth=".3" />)}
    </svg>
  );
}

export const up = (tl: Timeline, target: string, time: number, duration = 0.6) =>
  tl.fromTo(target, { yPercent: 125 }, { yPercent: 0, duration, ease: 'expo.out' }, time);
export const away = (tl: Timeline, target: string, time: number) =>
  tl.to(target, { yPercent: -125, duration: 0.35, ease: 'power3.in' }, time);
