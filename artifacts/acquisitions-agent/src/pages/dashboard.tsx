import { Link } from "wouter";
import { useGetPortfolioSummary } from "@workspace/api-client-react";
import { ArrowUpRight } from "lucide-react";
import { PageHead } from "@/components/shell";
import { Section, Stat, Sk, ErrorState, Empty, Verdict, Bar } from "@/components/ui-kit";
import { usd, pct, bps, num, STAGE_LABEL, ASSET_LABEL } from "@/lib/fmt";

export default function Dashboard() {
  const { data, isLoading, isError, refetch } = useGetPortfolioSummary();
  if (isError) return <ErrorState onRetry={() => refetch()} />;
  const maxStage = Math.max(1, ...(data?.stageBreakdown.map((s) => s.totalBasis) ?? [1]));
  return (
    <>
      <PageHead kicker={`Command Center · ${new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}`} title={<>The book, <em className="text-signal">at a glance.</em></>} />
      <div className="panel grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 mb-5 rule-top">
        {isLoading || !data ? Array.from({ length: 7 }).map((_, i) => <div key={i} className="p-4"><Sk className="h-3 w-16" /><Sk className="h-6 w-20 mt-2" /></div>) : (<>
          <Stat label="Pipeline basis" value={usd(data.totalPipelineBasis)} testid="text-basis" />
          <Stat label="Deals" value={`${data.activeDeals}/${data.totalDeals}`} sub="active / total" />
          <Stat label="Units" value={num(data.totalUnits)} />
          <Stat label="Avg levered IRR" value={pct(data.avgLeveredIrrPct)} tone="gain" />
          <Stat label="Avg dev spread" value={bps(data.avgDevSpreadBps)} />
          <Stat label="Avg score" value={num(data.avgScore, 1)} />
          <Stat label="Strong advantage" value={data.strongAdvantageCount} tone="signal" />
        </>)}
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        <Section title="Top-ranked deals" kicker="By buy box score" className="lg:col-span-8" action={<Link href="/pipeline" className="text-xs font-mono uppercase tracking-wider text-signal hover:underline" data-testid="link-all-deals">All deals</Link>}>
          {isLoading ? <div className="p-4 space-y-2">{[0, 1, 2, 3].map((i) => <Sk key={i} className="h-8" />)}</div> :
            !data?.topDeals.length ? <Empty title="No deals on the desk" body="Open an intake from the pipeline to start underwriting." /> : (
              <div className="overflow-x-auto"><table className="dt w-full"><thead><tr><th>Deal</th><th>Verdict</th><th>Score</th><th>IRR</th><th>EMx</th><th>YoC</th><th>Spread</th><th>DSCR</th><th></th></tr></thead>
                <tbody>{data.topDeals.map((d, i) => (
                  <tr key={d.id} className="rise" style={{ animationDelay: `${i * 40}ms` }}>
                    <td><Link href={`/deals/${d.id}`} className="font-sans text-[13px] font-medium hover:text-signal" data-testid={`link-deal-${d.id}`}>{d.dealName}</Link><div className="text-[10px] text-muted-foreground">{d.market} · {ASSET_LABEL[d.assetType]}</div></td>
                    <td><Verdict v={d.verdict} /></td><td className="font-semibold">{num(d.score, 0)}</td><td className="text-gain">{pct(d.leveredIrrPct)}</td><td>{d.equityMultiple.toFixed(2)}x</td><td>{pct(d.stabilizedYocPct, 2)}</td><td>{bps(d.devSpreadBps)}</td><td>{d.year1Dscr.toFixed(2)}</td>
                    <td><Link href={`/deals/${d.id}`}><ArrowUpRight className="h-3.5 w-3.5 inline text-muted-foreground" /></Link></td>
                  </tr>))}</tbody></table></div>)}
        </Section>

        <Section title="Market benchmarks" kicker="Rate tape" className="lg:col-span-4">
          {isLoading ? <div className="p-4 space-y-2">{[0, 1, 2, 3].map((i) => <Sk key={i} className="h-6" />)}</div> : (
            <div className="divide-y divide-dashed divide-border">
              {data?.benchmarks.map((b) => (
                <div key={b.label} className="flex items-center justify-between px-4 py-2.5">
                  <span className="text-[13px]">{b.label}</span>
                  <span className="flex items-baseline gap-3"><span className="num text-sm font-semibold">{b.value}</span>
                    <span className={`num text-[11px] ${b.delta.startsWith("-") ? "text-gain" : "text-signal"}`}>{b.delta}</span></span>
                </div>))}
            </div>)}
        </Section>

        <Section title="Stage breakdown" kicker="Basis by stage" className="lg:col-span-6">
          <div className="p-4 space-y-2.5">
            {isLoading ? [0, 1, 2, 3, 4].map((i) => <Sk key={i} className="h-5" />) : data?.stageBreakdown.map((s) => (
              <div key={s.stage} className="grid grid-cols-[110px_1fr_90px_28px] items-center gap-3">
                <span className="text-[12px]">{STAGE_LABEL[s.stage]}</span>
                <Bar value={s.totalBasis} max={maxStage} tone={s.stage === "passed" ? "ink" : "signal"} />
                <span className="num text-[11px] text-right">{usd(s.totalBasis)}</span>
                <span className="num text-[11px] text-right text-muted-foreground">{s.count}</span>
              </div>))}
          </div>
        </Section>

        <Section title="Market concentration" kicker="Exposure share" className="lg:col-span-6">
          <div className="p-4 space-y-2.5">
            {isLoading ? [0, 1, 2, 3].map((i) => <Sk key={i} className="h-5" />) : !data?.marketExposure.length ? <div className="text-sm text-muted-foreground">No exposure yet.</div> : data.marketExposure.map((m) => (
              <div key={m.market} className="grid grid-cols-[110px_1fr_60px_80px] items-center gap-3">
                <span className="text-[12px] truncate">{m.market}</span>
                <Bar value={m.sharePct} max={100} tone={m.sharePct > 30 ? "signal" : "ink"} />
                <span className="num text-[11px] text-right">{pct(m.sharePct)}</span>
                <span className="num text-[11px] text-right text-muted-foreground">{usd(m.totalBasis)}</span>
              </div>))}
          </div>
        </Section>
      </div>
    </>
  );
}
