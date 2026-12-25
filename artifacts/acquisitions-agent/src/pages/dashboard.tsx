import { Link } from "wouter";
import { useGetPortfolioSummary,useGetBenchmarks } from "@workspace/api-client-react";
import { ArrowUpRight } from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar as RBar,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { PageHead } from "@/components/shell";
import { Section, Stat, Sk, ErrorState, Empty, Verdict } from "@/components/ui-kit";
import { usd, pct, bps, num, STAGE_LABEL, ASSET_LABEL } from "@/lib/fmt";

export default function Dashboard() {
  const { data, isLoading, isError, refetch } = useGetPortfolioSummary();
  const rates=useGetBenchmarks({query:{staleTime:900000}});
  if (isError) return <ErrorState onRetry={() => refetch()} />;

  const activeStages = (data?.stageBreakdown ?? []).filter(
    (s) => s.stage !== "passed",
  );
  const stageChartData = activeStages.map((s) => ({
    name: STAGE_LABEL[s.stage]?.split(" ")[0]?.toUpperCase() ?? s.stage.toUpperCase(),
    basisM: Math.round((s.totalBasis / 1_000_000) * 100) / 100,
    count: s.count,
  }));

  const marketChartData = (data?.marketExposure ?? []).map((m) => ({
    name: m.market.split(",")[0].toUpperCase(),
    basisM: Math.round((m.totalBasis / 1_000_000) * 100) / 100,
    sharePct: m.sharePct,
  }));
  const peakMarketBasis = Math.max(
    0,
    ...marketChartData.map((m) => m.basisM),
  );

  const todayStamp = new Date()
    .toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
    .toUpperCase();

  return (
    <>
      <PageHead
        kicker={`ANNUAL PORTFOLIO REPORT · CONFIDENTIAL · FISCAL YEAR 2026`}
        title={
          <>
            CERTIFICATE OF
            <br />
            ACQUISITION STANDING
          </>
        }
        subtitle={`“Issued under the seal of the Acquisitions Desk to certify basis, yield, and the full weight of holdings — let none dispute what is recorded here.”`}
      />

      {/* Signature Obsidian Standing Banner */}
      <div className="obsidian-band px-5 py-4 mb-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="font-mono text-[9.5px] uppercase tracking-[0.2em] text-sidebar-foreground/60">
            STANDING CONFIRMED
          </div>
          <div className="font-display text-xl md:text-2xl tracking-[0.04em] text-gold mt-0.5">
            INSTITUTIONAL DESK — FIRST ORDER
          </div>
          <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-sidebar-foreground/65 mt-1">
            RATIFIED {todayStamp} · ACTIVE FILES {data?.activeDeals ?? "—"} · STRONG ADVANTAGE{" "}
            {data?.strongAdvantageCount ?? "—"}
          </div>
        </div>
        <div className="text-right">
          <div className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-sidebar-foreground/55">
            REGISTERED PIPELINE BASIS
          </div>
          <div className="num-display text-2xl md:text-3xl text-card mt-0.5">
            {data ? usd(data.totalPipelineBasis) : "—"}
          </div>
        </div>
      </div>

      {/* Archival 3x2 Certificate Metric Grid */}
      <div className="panel grid grid-cols-2 lg:grid-cols-3 mb-5">
        {isLoading || !data ? (
          Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="p-4 border-r border-b border-ink/20">
              <Sk className="h-3 w-24" />
              <Sk className="h-7 w-28 mt-2" />
            </div>
          ))
        ) : (
          <>
            <Stat
              label="Total Pipeline Basis"
              value={usd(data.totalPipelineBasis)}
              sub={`${data.activeDeals} active of ${data.totalDeals} registered files`}
              testid="text-basis"
            />
            <Stat
              label="Portfolio Units"
              value={num(data.totalUnits)}
              sub="Multifamily · Mixed-Use · BTR"
            />
            <Stat
              label="Avg Buy Box Score"
              value={num(data.avgScore, 1)}
              sub={`${data.strongAdvantageCount} deals clearing Strong Advantage`}
              tone="gold"
            />
            <Stat
              label="Avg Levered IRR"
              value={pct(data.avgLeveredIrrPct)}
              sub="5-year institutional DCF"
              tone="gain"
            />
            <Stat
              label="Avg Development Spread"
              value={bps(data.avgDevSpreadBps)}
              sub="Stabilized YoC minus Exit Cap"
            />
            <Stat
              label="Strong Advantage"
              value={`${data.strongAdvantageCount} / ${data.activeDeals}`}
              sub="Committee-ready allocations"
              tone="signal"
            />
          </>
        )}
      </div>

      {/* FIG. 01 — Archival Oxblood Area Chart */}
      <Section
        title="FIG. 01 — PIPELINE BASIS BY STAGE ($M)"
        kicker="LIVE LEDGER CURVE"
        className="mb-5"
        action={
          <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-signal">
            {data ? `${usd(data.totalPipelineBasis)} TOTAL` : ""}
          </span>
        }
      >
        <div className="h-52 px-4 py-3">
          {isLoading ? (
            <Sk className="h-full w-full" />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={stageChartData}>
                <defs>
                  <linearGradient id="oxbloodWash" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="hsl(4 51% 33%)" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="hsl(4 51% 33%)" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="1 3" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 10, fontFamily: "IBM Plex Mono", fill: "hsl(var(--muted-foreground))" }}
                  axisLine={{ stroke: "hsl(var(--ink) / 0.5)" }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v) => `$${v}M`}
                  tick={{ fontSize: 10, fontFamily: "IBM Plex Mono", fill: "hsl(var(--muted-foreground))" }}
                  axisLine={false}
                  tickLine={false}
                  width={54}
                />
                <Tooltip
                  contentStyle={{
                    fontFamily: "IBM Plex Mono",
                    fontSize: 11,
                    borderRadius: 0,
                    border: "1px solid hsl(var(--ink))",
                    background: "hsl(var(--card))",
                  }}
                  formatter={(v: number) => [`$${v.toFixed(2)}M`, "Stage Basis"]}
                />
                <Area
                  type="monotone"
                  dataKey="basisM"
                  stroke="hsl(4 51% 33%)"
                  strokeWidth={2}
                  fill="url(#oxbloodWash)"
                  dot={{ r: 3, fill: "hsl(4 51% 33%)", strokeWidth: 0 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </Section>

      {/* Editorial Pull Quote + FIG. 02 Bar Chart & Rate Tape */}
      <div className="grid lg:grid-cols-12 gap-5 mb-5">
        <div className="panel lg:col-span-5 p-6 flex flex-col justify-between bg-card">
          <div>
            <div className="font-editorial text-5xl leading-none text-gold select-none">“</div>
            <p className="font-editorial italic text-[22px] md:text-[25px] leading-[1.35] text-foreground mt-1">
              A portfolio is not assembled. It is{" "}
              <span className="text-signal">underwritten</span> — basis by basis,
              covenant by covenant, until every return answers to the ledger.
            </p>
          </div>
          <div className="eyebrow mt-6 pt-3 border-t border-border">
            — THE INVESTMENT COMMITTEE · ACQ/4.0 ARCHIVE
          </div>
        </div>

        <div className="lg:col-span-7 flex flex-col gap-5">
          <Section
            title="FIG. 02 — EXPOSURE BY MARKET ($M)"
            kicker="PEAK ALLOCATION IN GOLD"
          >
            <div className="h-40 px-4 pt-3 pb-1">
              {isLoading ? (
                <Sk className="h-full w-full" />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={marketChartData} barSize={28}>
                    <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="1 3" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 10, fontFamily: "IBM Plex Mono", fill: "hsl(var(--muted-foreground))" }}
                      axisLine={{ stroke: "hsl(var(--ink) / 0.6)" }}
                      tickLine={false}
                    />
                    <YAxis
                      tickFormatter={(v) => `$${v}M`}
                      tick={{ fontSize: 10, fontFamily: "IBM Plex Mono", fill: "hsl(var(--muted-foreground))" }}
                      axisLine={false}
                      tickLine={false}
                      width={48}
                    />
                    <Tooltip
                      contentStyle={{
                        fontFamily: "IBM Plex Mono",
                        fontSize: 11,
                        borderRadius: 0,
                        border: "1px solid hsl(var(--ink))",
                        background: "hsl(var(--card))",
                      }}
                      formatter={(v: number) => [`$${v.toFixed(2)}M`, "Market Basis"]}
                    />
                    <RBar dataKey="basisM">
                      {marketChartData.map((entry, idx) => (
                        <Cell
                          key={idx}
                          fill={
                            entry.basisM === peakMarketBasis
                              ? "hsl(41 47% 44%)"
                              : "hsl(40 18% 10%)"
                          }
                        />
                      ))}
                    </RBar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
            {/* 2-Column Archival Benchmark Ledger Strip */}
            <div className="grid sm:grid-cols-2 border-t border-ink/80 divide-y sm:divide-y-0 sm:divide-x divide-ink/25">
              {rates.isError && <p role="alert" className="p-3 text-xs">FRED rates unavailable</p>}
              {rates.isLoading && <p className="p-3 text-xs">Loading FRED rates…</p>}
              {(rates.data ?? data?.benchmarks ?? []).slice(0, 4).map((b) => (
                <div
                  key={b.label}
                  className="flex flex-wrap gap-1 items-center justify-between px-4 py-2 border-b border-border last:border-b-0"
                >
                  <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                    {b.label}
                  </span>
                  <span className="flex flex-wrap items-baseline gap-2.5">
                    <span className="num text-[12px] font-semibold text-foreground">
                      {b.value}
                    </span>
                    <span
                      className={`num text-[10px] ${b.delta.startsWith("-") ? "text-gain" : "text-signal"}`}
                    >
                      {b.delta}
                    </span>
                  </span>
                </div>
              ))}
            </div>
          </Section>
        </div>
      </div>

      {/* SCHEDULE A — Registered Holdings Table */}
      <Section
        title="SCHEDULE A — REGISTERED HOLDINGS OF RECORD"
        kicker={`VERIFIED BY ACQ/4.0 ENGINE · ${todayStamp}`}
        action={
          <Link
            href="/pipeline"
            className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-signal hover:underline font-medium"
            data-testid="link-all-deals"
          >
            OPEN FULL REGISTRY →
          </Link>
        }
      >
        {isLoading ? (
          <div className="p-4 space-y-2">
            {[0, 1, 2, 3].map((i) => (
              <Sk key={i} className="h-9" />
            ))}
          </div>
        ) : !data?.topDeals.length ? (
          <Empty
            title="No deals on the desk"
            body="Open an intake from the pipeline to begin institutional underwriting."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="dt w-full">
              <thead>
                <tr>
                  <th className="!pl-4">Asset / Edition</th>
                  <th>Verdict</th>
                  <th>Score</th>
                  <th>Basis</th>
                  <th>IRR</th>
                  <th>EMx</th>
                  <th>YoC</th>
                  <th>Spread</th>
                  <th>DSCR</th>
                  <th className="!pr-4"></th>
                </tr>
              </thead>
              <tbody>
                {data.topDeals.map((d, i) => (
                  <tr
                    key={d.id}
                    className="rise"
                    style={{ animationDelay: `${i * 40}ms` }}
                  >
                    <td className="!pl-4">
                      <Link
                        href={`/deals/${d.id}`}
                        className="font-sans text-[13px] font-semibold hover:text-signal text-foreground"
                        data-testid={`link-deal-${d.id}`}
                      >
                        {d.dealName}
                      </Link>
                      <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                        {d.market} · {ASSET_LABEL[d.assetType]} · {d.units} UNITS
                      </div>
                    </td>
                    <td>
                      <Verdict v={d.verdict} />
                    </td>
                    <td className="font-bold">{num(d.score, 0)}</td>
                    <td>{usd(d.totalDevelopmentCost)}</td>
                    <td className={d.leveredIrrPct >= 15 ? "text-gain font-semibold" : "text-signal"}>
                      {pct(d.leveredIrrPct)}
                    </td>
                    <td>{d.equityMultiple.toFixed(2)}x</td>
                    <td>{pct(d.stabilizedYocPct, 2)}</td>
                    <td>{bps(d.devSpreadBps)}</td>
                    <td>{d.year1Dscr.toFixed(2)}x</td>
                    <td className="!pr-4">
                      <Link href={`/deals/${d.id}`}>
                        <ArrowUpRight className="h-3.5 w-3.5 inline text-muted-foreground hover:text-ink" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </>
  );
}
