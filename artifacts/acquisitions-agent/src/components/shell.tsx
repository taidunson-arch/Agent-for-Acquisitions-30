import type { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { LayoutGrid, ListFilter, Columns3, ShieldCheck, Menu, FolderInput, Radar, BriefcaseBusiness, Activity, BookOpen, Landmark } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Command", icon: LayoutGrid, code: "01" },
  { href: "/pipeline", label: "Pipeline", icon: ListFilter, code: "02" },
  { href: "/compare", label: "Compare", icon: Columns3, code: "03" },
  { href: "/buy-boxes", label: "Buy Boxes", icon: ShieldCheck, code: "04" },
  { href: "/intake", label: "Broker package", icon: FolderInput, code: "05" },
  {href:"/markets",label:"Markets",icon:Radar,code:"06"},
  {href:"/strategy",label:"Strategy",icon:BriefcaseBusiness,code:"07"},
  {href:"/risk",label:"Risk",icon:Activity,code:"08"},
  {href:"/learning",label:"Learning",icon:BookOpen,code:"09"},
  {href:"/committee",label:"Committee",icon:Landmark,code:"10"},
];

export function Shell({ children }: { children: ReactNode }) {
  const [loc] = useLocation();
  const [open, setOpen] = useState(false);
  const active = (h: string) =>
    h === "/"
      ? loc === "/"
      : loc.startsWith(h) || (h === "/pipeline" && loc.startsWith("/deals"));

  return (
    <div className="min-h-[100dvh] flex bg-background">
      <aside
        className={cn(
          "fixed md:sticky top-0 z-40 h-[100dvh] w-56 shrink-0 bg-sidebar text-sidebar-foreground flex flex-col border-r border-sidebar-border transition-transform md:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="px-5 pt-6 pb-5 border-b border-sidebar-border">
          <div className="flex items-center gap-2">
            <span className="inline-block h-2.5 w-2.5 border border-gold bg-gold/25 rotate-45" />
            <span className="font-display text-2xl tracking-tight text-sidebar-accent-foreground">
              ACQ<span className="text-gold">/4.0</span>
            </span>
          </div>
          <div className="eyebrow !text-sidebar-foreground/55 mt-1.5">
            Office of Acquisitions
          </div>
        </div>
        <nav className="flex-1 py-3">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              onClick={() => setOpen(false)}
              data-testid={`link-nav-${n.label.toLowerCase().replace(" ", "-")}`}
              className={cn(
                "group relative flex items-center gap-3 px-5 py-2.5 text-[12px] font-mono uppercase tracking-[0.12em] transition-colors",
                active(n.href)
                  ? "text-gold bg-sidebar-accent"
                  : "text-sidebar-foreground/70 hover:text-sidebar-accent-foreground",
              )}
            >
              <span
                className={cn(
                  "absolute left-0 top-0 bottom-0 w-[3px] bg-gold origin-top transition-transform duration-300",
                  active(n.href) ? "scale-y-100" : "scale-y-0",
                )}
              />
              <span className="text-[10px] text-sidebar-foreground/40">
                {n.code}
              </span>
              <n.icon className="h-3.5 w-3.5" />
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="p-5 border-t border-sidebar-border">
          <div className="eyebrow !text-sidebar-foreground/45">Registry Engine</div>
          <div className="font-mono text-[10.5px] text-sidebar-foreground/75 mt-1">
            DCF v4.0 · Live Formulas
          </div>
          <div className="flex items-center gap-1.5 mt-2 font-mono text-[10px] uppercase tracking-wider text-gold">
            <span className="h-1.5 w-1.5 bg-gold animate-pulse" />
            Market research
          </div>
        </div>
      </aside>

      {open && (
        <div
          className="fixed inset-0 z-30 bg-ink/50 md:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <div className="md:hidden flex items-center gap-3 px-4 py-3 border-b border-ink bg-card sticky top-0 z-20">
          <button data-testid="button-menu" onClick={() => setOpen(true)}>
            <Menu className="h-5 w-5" />
          </button>
          <span className="font-display text-lg">
            ACQ<span className="text-gold font-mono text-xs">/4.0</span>
          </span>
        </div>

        {/* Monarch Archival Masthead Strip */}
        <div className="px-4 md:px-8 pt-5 max-w-[1600px] w-full mx-auto">
          <div className="grid grid-cols-2 lg:grid-cols-[200px_1fr_92px_92px_168px] border border-ink bg-card text-[10px] font-mono uppercase tracking-[0.14em]">
            <div className="px-3.5 py-2.5 border-b lg:border-b-0 border-r border-ink/80 flex items-center gap-2 font-semibold text-foreground">
              <span className="inline-block h-2 w-2 border border-ink bg-gold/40 rotate-45 shrink-0" />
              <span className="truncate">ACQ / 4.0 DESK</span>
            </div>
            <div className="px-3.5 py-2.5 border-b lg:border-b-0 lg:border-r border-ink/80 text-muted-foreground flex items-center truncate">
              OFFICE OF THE REGISTRAR · DEPT. OF HOLDINGS
            </div>
            <div className="hidden lg:flex items-center justify-center px-3 py-2.5 border-r border-ink/80 text-muted-foreground">
              FY 2025
            </div>
            <div className="hidden lg:flex items-center justify-center px-3 py-2.5 border-r border-ink/80 bg-ink text-card font-semibold">
              FY 2026
            </div>
            <div className="hidden lg:flex items-center justify-end px-3.5 py-2.5 text-muted-foreground">
              ISSUE N° 030 / LIVE
            </div>
          </div>
        </div>

        <main
          key={loc.split("/")[1]}
          className="rise px-4 md:px-8 py-5 max-w-[1600px] w-full mx-auto flex-1"
        >
          {children}
        </main>
      </div>
    </div>
  );
}

export function PageHead({
  kicker,
  title,
  subtitle,
  children,
}: {
  kicker: string;
  title: ReactNode;
  subtitle?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 pb-5 mb-5 border-b-2 border-ink">
      <div className="max-w-3xl">
        <div className="eyebrow">{kicker}</div>
        <h1 className="font-display text-3xl md:text-5xl leading-[0.96] mt-1.5 text-foreground">
          {title}
        </h1>
        {subtitle && (
          <p className="font-editorial italic text-[17px] md:text-[19px] text-foreground/80 mt-2 leading-snug">
            {subtitle}
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}
