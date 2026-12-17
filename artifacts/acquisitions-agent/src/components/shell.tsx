import type { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { LayoutGrid, ListFilter, Columns3, ShieldCheck, Menu } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Command", icon: LayoutGrid, code: "01" },
  { href: "/pipeline", label: "Pipeline", icon: ListFilter, code: "02" },
  { href: "/compare", label: "Compare", icon: Columns3, code: "03" },
  { href: "/buy-boxes", label: "Buy Boxes", icon: ShieldCheck, code: "04" },
];

export function Shell({ children }: { children: ReactNode }) {
  const [loc] = useLocation();
  const [open, setOpen] = useState(false);
  const active = (h: string) => (h === "/" ? loc === "/" : loc.startsWith(h) || (h === "/pipeline" && loc.startsWith("/deals")));
  return (
    <div className="min-h-[100dvh] flex">
      <aside className={cn("fixed md:sticky top-0 z-40 h-[100dvh] w-56 shrink-0 bg-sidebar text-sidebar-foreground flex flex-col transition-transform md:translate-x-0", open ? "translate-x-0" : "-translate-x-full")}>
        <div className="px-5 pt-6 pb-5 border-b border-sidebar-border">
          <div className="flex items-baseline gap-1">
            <span className="font-display text-3xl text-white">ACQ</span>
            <span className="font-mono text-signal text-sm">/3.0</span>
          </div>
          <div className="eyebrow !text-sidebar-foreground/50 mt-1">Acquisitions Desk</div>
        </div>
        <nav className="flex-1 py-3">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} onClick={() => setOpen(false)} data-testid={`link-nav-${n.label.toLowerCase().replace(" ", "-")}`}
              className={cn("group relative flex items-center gap-3 px-5 py-2.5 text-sm transition-colors", active(n.href) ? "text-white bg-sidebar-accent" : "text-sidebar-foreground/70 hover:text-white")}>
              <span className={cn("absolute left-0 top-0 bottom-0 w-[3px] bg-signal origin-top transition-transform duration-300", active(n.href) ? "scale-y-100" : "scale-y-0")} />
              <span className="font-mono text-[10px] text-sidebar-foreground/40">{n.code}</span>
              <n.icon className="h-4 w-4" />
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="p-5 border-t border-sidebar-border">
          <div className="eyebrow !text-sidebar-foreground/40">Model</div>
          <div className="font-mono text-[11px] text-sidebar-foreground/70 mt-1">DCF engine v3.0 · live formulas</div>
          <div className="flex items-center gap-1.5 mt-2 font-mono text-[10px] text-gain brightness-150"><span className="h-1.5 w-1.5 rounded-full bg-current animate-pulse" />Rates synced</div>
        </div>
      </aside>
      {open && <div className="fixed inset-0 z-30 bg-ink/40 md:hidden" onClick={() => setOpen(false)} />}
      <div className="flex-1 min-w-0">
        <div className="md:hidden flex items-center gap-3 px-4 py-3 border-b border-border bg-card sticky top-0 z-20">
          <button data-testid="button-menu" onClick={() => setOpen(true)}><Menu className="h-5 w-5" /></button>
          <span className="font-display text-xl">ACQ<span className="text-signal font-mono text-xs">/3.0</span></span>
        </div>
        <main key={loc.split("/")[1]} className="rise px-4 md:px-8 py-6 max-w-[1600px] mx-auto">{children}</main>
      </div>
    </div>
  );
}

export function PageHead({ kicker, title, children }: { kicker: string; title: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 pb-4 mb-5 border-b-2 border-ink">
      <div>
        <div className="eyebrow">{kicker}</div>
        <h1 className="font-display text-4xl md:text-5xl leading-none mt-1">{title}</h1>
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}
