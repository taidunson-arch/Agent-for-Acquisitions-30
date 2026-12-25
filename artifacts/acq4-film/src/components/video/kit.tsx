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

export function Brand({ style }: { style?: CSSProperties }) {
  return <span className="brand wide" style={style}><i /><span>ACQ<em>/4.0</em></span></span>;
}

/** Keeps the sample figures honest wherever they appear. */
export const Tag = ({ style }: { style?: CSSProperties }) => (
  <span className="abs body tag" style={style}>Illustrative 214-unit deal</span>
);

/** Oxblood binding ribbon. Animate `.ribbon path` strokeDashoffset 1 to 0. */
export function Ribbon({ d, name, w = 2.6, style }: { d: string; name: string; w?: number; style?: CSSProperties }) {
  return (
    <svg className={`fill ribbon ${name}`} viewBox="0 0 177.778 100" fill="none" style={style}>
      <path d={d} pathLength={1} stroke="var(--ox-deep)" strokeWidth={w} />
      <path d={d} pathLength={1} stroke="var(--ox-lit)" strokeWidth={w * 0.72} />
    </svg>
  );
}

export const draw = (tl: Timeline, name: string, time: number, duration: number, ease = 'power2.inOut') =>
  tl.fromTo(`.${name} path`, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration, ease }, time);

export const up = (tl: Timeline, target: string, time: number, duration = 0.6) =>
  tl.fromTo(target, { yPercent: 125 }, { yPercent: 0, duration, ease: 'expo.out' }, time);
export const away = (tl: Timeline, target: string, time: number) =>
  tl.to(target, { yPercent: -125, duration: 0.35, ease: 'power3.in' }, time);
