import type { ReactNode } from "react";
import { AlertTriangle, RotateCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { verdictTone } from "@/lib/fmt";

export function Verdict({ v, size = "sm" }: { v: string; size?: "sm" | "lg" }) {
  const t = verdictTone(v);
  const cls = t === "gain" ? "text-gain border-gain/40 bg-gain/8" : t === "warn" ? "text-warn border-warn/40 bg-warn/10" : "text-signal border-signal/40 bg-signal/8";
  return (
    <span data-testid="status-verdict" className={cn("inline-flex items-center gap-1.5 border font-mono uppercase tracking-wider whitespace-nowrap", size === "lg" ? "text-xs px-2.5 py-1" : "text-[10px] px-1.5 py-0.5", cls)}>
      <span className={cn("h-1.5 w-1.5 rounded-full", t === "gain" ? "bg-gain" : t === "warn" ? "bg-warn" : "bg-signal")} />
      {v}
    </span>
  );
}

export function Stat({ label, value, sub, tone, testid }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "gain" | "signal" | "warn"; testid?: string }) {
  return (
    <div className="px-4 py-3 border-r border-border last:border-r-0 min-w-0">
      <div className="eyebrow">{label}</div>
      <div data-testid={testid} className={cn("num text-xl mt-1 truncate", tone === "gain" && "text-gain", tone === "signal" && "text-signal", tone === "warn" && "text-warn")}>{value}</div>
      {sub && <div className="text-[11px] text-muted-foreground mt-0.5 truncate">{sub}</div>}
    </div>
  );
}

export function Section({ title, kicker, action, children, className }: { title: string; kicker?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("panel rise", className)}>
      <header className="flex items-end justify-between gap-3 px-4 pt-3 pb-2 border-b border-border">
        <div>
          {kicker && <div className="eyebrow">{kicker}</div>}
          <h2 className="font-display text-lg leading-tight">{title}</h2>
        </div>
        {action}
      </header>
      <div>{children}</div>
    </section>
  );
}

export function Sk({ className }: { className?: string }) {
  return <div className={cn("animate-pulse bg-muted rounded-sm", className)} />;
}

export function ErrorState({ title = "Could not load", message, onRetry }: { title?: string; message?: string; onRetry?: () => void }) {
  return (
    <div className="panel p-10 flex flex-col items-center text-center gap-3 rise">
      <AlertTriangle className="h-6 w-6 text-signal" />
      <div className="font-display text-2xl">{title}</div>
      <p className="text-sm text-muted-foreground max-w-md">{message ?? "The underwriting service did not respond. Nothing was changed."}</p>
      {onRetry && (
        <button data-testid="button-retry" onClick={onRetry} className="mt-2 inline-flex items-center gap-2 border border-ink px-3 py-1.5 text-xs font-mono uppercase tracking-wider hover:bg-ink hover:text-background transition-colors">
          <RotateCw className="h-3.5 w-3.5" /> Retry
        </button>
      )}
    </div>
  );
}

export function Empty({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="p-10 flex flex-col items-center text-center gap-2">
      <div className="relative h-14 w-14 mb-2">
        <div className="absolute inset-0 border border-dashed border-ink/30 rotate-6" />
        <div className="absolute inset-0 border border-ink/50 bg-card" />
        <div className="absolute left-2 right-2 top-3 h-px bg-signal" />
        <div className="absolute left-2 right-5 top-6 h-px bg-ink/30" />
        <div className="absolute left-2 right-3 top-9 h-px bg-ink/30" />
      </div>
      <div className="font-display text-xl">{title}</div>
      <p className="text-sm text-muted-foreground max-w-sm">{body}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function Btn({ children, variant = "ink", className, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "ink" | "signal" | "ghost" | "line" }) {
  return (
    <button
      {...p}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium tracking-wide transition-all active:scale-[0.97] disabled:opacity-50 disabled:pointer-events-none rounded-sm",
        variant === "ink" && "bg-ink text-background hover:bg-ink/85",
        variant === "signal" && "bg-signal text-white hover:brightness-110",
        variant === "line" && "border border-ink/25 hover:border-ink bg-card",
        variant === "ghost" && "hover:bg-muted",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Bar({ value, max = 100, tone = "ink" }: { value: number; max?: number; tone?: "ink" | "signal" | "gain" }) {
  const w = Math.max(0, Math.min(100, (value / (max || 1)) * 100));
  return (
    <div className="h-1.5 bg-muted w-full overflow-hidden">
      <div className={cn("h-full origin-left transition-transform duration-700", tone === "ink" ? "bg-ink" : tone === "signal" ? "bg-signal" : "bg-gain")} style={{ width: "100%", transform: `scaleX(${w / 100})` }} />
    </div>
  );
}
