import type { ReactNode } from "react";
import { AlertTriangle, RotateCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { verdictTone } from "@/lib/fmt";

export function Verdict({ v, size = "sm" }: { v: string; size?: "sm" | "lg" }) {
  const t = verdictTone(v);
  const cls =
    t === "gain"
      ? "text-gain border-gain bg-gain/8"
      : t === "warn"
        ? "text-gold border-gold bg-gold/10"
        : "text-signal border-signal bg-signal/8";
  return (
    <span
      data-testid="status-verdict"
      className={cn(
        "inline-flex items-center gap-1.5 border font-mono uppercase tracking-[0.12em] whitespace-nowrap font-medium",
        size === "lg" ? "text-[11px] px-2.5 py-1" : "text-[9.5px] px-2 py-0.5",
        cls,
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 shrink-0",
          t === "gain" ? "bg-gain" : t === "warn" ? "bg-gold" : "bg-signal",
        )}
      />
      {v}
    </span>
  );
}

export function Stat({
  label,
  value,
  sub,
  tone,
  testid,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: "gain" | "signal" | "warn" | "gold";
  testid?: string;
}) {
  return (
    <div className="px-4 py-3.5 border-r border-b border-ink/25 last:border-r-0 min-w-0 bg-card">
      <div className="eyebrow">{label}</div>
      <div
        data-testid={testid}
        className={cn(
          "num-display text-[22px] md:text-[26px] leading-tight mt-1.5 truncate",
          tone === "gain" && "text-gain",
          tone === "signal" && "text-signal",
          (tone === "warn" || tone === "gold") && "text-gold",
        )}
      >
        {value}
      </div>
      {sub && (
        <div className="font-mono text-[10px] text-muted-foreground mt-1 truncate">
          {sub}
        </div>
      )}
    </div>
  );
}

export function Section({
  title,
  kicker,
  action,
  children,
  className,
}: {
  title: string;
  kicker?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("panel rise", className)}>
      <header className="flex items-center justify-between gap-3 px-4 py-2.5 schedule-bar">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 min-w-0">
          <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-foreground">
            {title}
          </h2>
          {kicker && (
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground truncate">
              {kicker}
            </span>
          )}
        </div>
        {action}
      </header>
      <div>{children}</div>
    </section>
  );
}

export function Sk({ className }: { className?: string }) {
  return <div className={cn("animate-pulse bg-muted", className)} />;
}

export function ErrorState({
  title = "Could not load",
  message,
  onRetry,
}: {
  title?: string;
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <div className="panel p-10 flex flex-col items-center text-center gap-3 rise">
      <AlertTriangle className="h-6 w-6 text-signal" />
      <div className="font-display text-2xl">{title}</div>
      <p className="text-sm text-muted-foreground max-w-md">
        {message ?? "The underwriting service did not respond. Nothing was changed."}
      </p>
      {onRetry && (
        <button
          data-testid="button-retry"
          onClick={onRetry}
          className="mt-2 inline-flex items-center gap-2 border border-ink px-3.5 py-1.5 text-xs font-mono uppercase tracking-wider hover:bg-ink hover:text-card transition-colors"
        >
          <RotateCw className="h-3.5 w-3.5" /> Retry
        </button>
      )}
    </div>
  );
}

export function Empty({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="p-10 flex flex-col items-center text-center gap-2">
      <div className="relative h-14 w-14 mb-2">
        <div className="absolute inset-0 border border-ink/40 translate-x-1 translate-y-1" />
        <div className="absolute inset-0 border border-ink bg-card" />
        <div className="absolute left-2 right-2 top-3 h-[2px] bg-gold" />
        <div className="absolute left-2 right-5 top-6 h-px bg-ink/40" />
        <div className="absolute left-2 right-3 top-9 h-px bg-ink/40" />
      </div>
      <div className="font-display text-xl">{title}</div>
      <p className="font-editorial italic text-[15px] text-muted-foreground max-w-sm">
        {body}
      </p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function Btn({
  children,
  variant = "ink",
  className,
  ...p
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "ink" | "signal" | "ghost" | "line";
}) {
  return (
    <button
      {...p}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-[11px] font-mono uppercase tracking-[0.1em] font-medium transition-all active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none",
        variant === "ink" && "bg-ink text-card border border-ink hover:bg-ink/85",
        variant === "signal" &&
          "bg-signal text-white border border-signal hover:brightness-110",
        variant === "line" &&
          "border border-ink/70 hover:bg-ink hover:text-card bg-card text-foreground",
        variant === "ghost" && "hover:bg-muted text-foreground",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Bar({
  value,
  max = 100,
  tone = "ink",
}: {
  value: number;
  max?: number;
  tone?: "ink" | "signal" | "gain" | "gold";
}) {
  const w = Math.max(0, Math.min(100, (value / (max || 1)) * 100));
  return (
    <div className="h-2 bg-muted w-full overflow-hidden border border-ink/15">
      <div
        className={cn(
          "h-full origin-left transition-transform duration-700",
          tone === "ink"
            ? "bg-ink"
            : tone === "gold"
              ? "bg-gold"
              : tone === "signal"
                ? "bg-signal"
                : "bg-gain",
        )}
        style={{ width: "100%", transform: `scaleX(${w / 100})` }}
      />
    </div>
  );
}
