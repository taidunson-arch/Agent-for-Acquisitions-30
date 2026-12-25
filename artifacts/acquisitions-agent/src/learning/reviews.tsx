import {refreshDeal} from "@/lib/refresh";
import { useState } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  getGetLearningQueryKey,
  useRecordDecision,
  useRecordEvidence,
  useUpdateDeal,
  type LearningReport,
  type DecisionEntry,
  type EvidenceEntry,
} from "@workspace/api-client-react";
import { money } from "../risk/report";
import { pct, mult } from "../lib/fmt";
import { Btn } from "../components/ui-kit";
import {
  accuracy,
  errors,
  replay,
  brokerScores,
  panel,
  date,
  type ReviewProps,
} from "./model";
export function Accuracy({ data }: { data: LearningReport }) {
  const rows = accuracy(data.deals);
  return (
    <section className={panel}>
      <h2 className="font-display text-xl">
        Forecast accuracy · {rows.length} property-years
      </h2>
      <p>
        Compare actual annual performance with the original locked DCF. Bias is
        actual minus plan divided by absolute planned dollars across the sample.
        Absolute error ignores direction.
      </p>
      {!rows.length ? (
        <p className="border-t border-border pt-3">
          No annual results yet. In Execution → Operating results, lock the
          underwriting before entering actuals.
        </p>
      ) : (
        <>
          <div className="overflow-auto">
            <table className="dt w-full whitespace-nowrap">
              <thead>
                <tr>
                  <th>Metric</th>
                  <th>Bias</th>
                  <th>Absolute error</th>
                  <th>Below plan</th>
                  <th>Above plan</th>
                  <th>Pattern</th>
                </tr>
              </thead>
              <tbody>
                {[
                  "Effective income",
                  "Operating expenses",
                  "Reserves",
                  "NOI",
                  "Debt service",
                  "Cash before tax",
                ].map((name, i) => {
                  const e = errors(rows.map((x) => x.metrics[i]));
                  const optimistic =
                    e && ([1, 2, 4].includes(i) ? e.under : e.over);
                  return (
                    <tr key={name}>
                      <td>{name}</td>
                      <td>{pct(e?.signed)}</td>
                      <td>{pct(e?.absolute)}</td>
                      <td>{e?.over ?? "—"}</td>
                      <td>{e?.under ?? "—"}</td>
                      <td>
                        {!e || rows.length < 3
                          ? "Limited history"
                          : optimistic! > rows.length / 2
                            ? "Optimistic"
                            : e.over + e.under - optimistic! > rows.length / 2
                              ? "Conservative"
                              : "Mixed"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {rows.map((r) => (
            <p key={r.d.id + r.year}>
              <b>
                {r.d.name} · Year {r.year}
              </b>{" "}
              · NOI {money(r.expected)} planned / {money(r.actual)} actual ·{" "}
              {money(r.actual - r.expected)} variance
            </p>
          ))}
        </>
      )}
      {data.deals.map((d) => (
        <div
          className="flex gap-3 flex-wrap justify-between border-t border-border pt-2"
          key={d.id}
        >
          <span>
            {d.name} ·{" "}
            {d.lockedAt
              ? `Locked ${date(d.lockedAt)} · ${d.actuals.length} years entered`
              : "Not locked"}
          </span>
          <Link
            className="underline"
            href={"/execution/" + d.id + "?actuals=1"}
          >
            Operating results →
          </Link>
        </div>
      ))}
    </section>
  );
}
export function Decisions({ data, deal }: ReviewProps) {
  const qc = useQueryClient();
  const save = useRecordDecision();
  const [cut, setCut] = useState(""),
    [action, choose] = useState<DecisionEntry["action"]>("Pursue");
  const rows = replay(data, cut ? cut + "T23:59:59.999Z" : "9999");
  const matched = rows.filter((x) => x.actual != null);
  return (
    <>
      <section className={panel}>
        <h2 className="font-display text-xl">
          Record a decision · {deal.name}
        </h2>
        <p>
          Freeze the current buy box, bid ceiling and forecast at your test
          price. The timestamp is assigned now. This entry cannot be edited or
          backdated and does not change deal stage.
        </p>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const f = e.currentTarget;
            const fields = new FormData(f);
            save.mutate(
              {
                data: {
                  dealId: deal.id,
                  revision: deal.revision,
                  reason: String(fields.get("reason")).trim(),
                  action,
                  price: Number(fields.get("price")),
                },
              },
              {
                onSuccess: () => {
                  f.reset();
                  choose("Pursue");
                  qc.invalidateQueries({ queryKey: getGetLearningQueryKey() });
                },
              },
            );
          }}
        >
          <div className="grid sm:grid-cols-2 gap-3">
            <label>
              Decision
              <select
                className="field w-full"
                value={action}
                onChange={(e) =>
                  choose(e.target.value as DecisionEntry["action"])
                }
              >
                {["Pursue", "Reprice", "Reject"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Test price · $
              <input
                required
                name="price"
                type="number"
                min={1}
                className="field w-full"
              />
            </label>
          </div>
          <label className="block">
            Investment rationale
            <textarea
              required
              maxLength={1500}
              name="reason"
              className="field w-full"
              placeholder="Which evidence drove this decision?"
            />
          </label>
          <Btn disabled={save.isPending} type="submit">
            Record snapshot
          </Btn>
        </form>
        <p role="status">
          {save.isError
            ? (save.error as any).data?.error || "Save failed"
            : save.isSuccess
              ? "Decision recorded."
              : ""}
        </p>
      </section>
      <section className={panel}>
        <div className="flex flex-wrap justify-between items-center gap-3">
          <h2 className="font-display text-xl">Decision replay · all deals</h2>
          <label>
            As of · UTC{" "}
            <input
              className="field !w-auto"
              type="date"
              value={cut}
              onChange={(e) => setCut(e.target.value)}
            />
          </label>
        </div>
        <p>
          {rows.length} decisions · {matched.length} with subsequent year-one
          results · {matched.filter((x) => x.meets).length} met forecast NOI.
          Each decision is counted separately.
        </p>
        <p className="text-xs text-muted-foreground">
          Only frozen decisions and results recorded by the cutoff are shown.
          Existing actuals disqualify a snapshot from backtesting. No future
          data or inferred returns for unowned assets.
        </p>
        {rows.map(({ d, actual, asOf }) => (
          <article
            className="border-t border-border pt-3 space-y-1 break-words"
            key={d.id}
          >
            <b>
              {d.action} · {d.name}
            </b>{" "}
            · {date(d.at)}
            <p>{d.reason}</p>
            <p>
              Ask {money(d.ask)} · Tested {money(d.price)} · Ceiling{" "}
              {money(d.ceiling)} · {d.verdict}
            </p>
            <p>
              {d.policy.name} / {d.policy.versionTag} · IRR {pct(d.irr, 2)} vs{" "}
              {pct(d.policy.minLeveredIrrPct)} minimum · {mult(d.multiple)}{" "}
              equity · Year 1 DSCR {d.coverage ? mult(d.coverage) : "—"}
            </p>
            <p>
              Year 1 NOI {money(d.noi)} ·{" "}
              {d.knownActuals
                ? "Retrospective only"
                : actual == null
                  ? "Awaiting outcome"
                  : `Actual ${money(actual)} (${money(actual - d.noi)} variance) · recorded ${date(asOf!)}`}
            </p>
          </article>
        ))}
      </section>
    </>
  );
}
export function Brokers({ data, deal }: ReviewProps) {
  const qc = useQueryClient();
  const save = useRecordEvidence(),
    assign = useUpdateDeal();
  const scores = brokerScores(data.evidence);
  const [choice, pick] = useState(0);
  const claim = deal.claims[choice];
  const refresh = () => refreshDeal(qc,deal.id);
  const noi = deal.claims.filter((x) => x.metric === "NOI");
  return (
    <>
      <section className={panel}>
        <h2 className="font-display text-xl">
          Source verification · {deal.name}
        </h2>
        {deal.broker ? (
          <p>Broker · {deal.broker}</p>
        ) : (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const brokerName = String(
                new FormData(e.currentTarget).get("broker"),
              ).trim();
              if (brokerName)
                assign.mutate(
                  { id: deal.id, data: { brokerName } },
                  { onSuccess: refresh },
                );
            }}
          >
            <input
              className="field"
              aria-label="Broker name"
              name="broker"
              required
              placeholder="Broker name"
            />
            <Btn disabled={assign.isPending}>Assign broker</Btn>
            {assign.isError && "Unable to assign broker."}
          </form>
        )}
        {new Set(noi.map((x) => x.claim)).size > 1 && (
          <p className="border-l-2 border-gold pl-3">
            Reported NOI differs:{" "}
            {noi
              .map((x) => `${x.kind.toUpperCase()} ${money(x.claim)}`)
              .join(" · ")}
            . Check the reporting periods and adjustments. No automatic penalty.
          </p>
        )}
        {!claim ? (
          <Link className="underline" href={"/intake/" + deal.id}>
            Import documents to compare reported figures →
          </Link>
        ) : (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const el = e.currentTarget;
              const f = new FormData(el);
              save.mutate(
                {
                  data: {
                    dealId: deal.id,
                    revision: deal.revision,
                    docId: claim.docId,
                    metric: claim.metric as EvidenceEntry["metric"],
                    verified: Number(f.get("amount")),
                    source: String(f.get("source")).trim(),
                  },
                },
                {
                  onSuccess: () => {
                    el.reset();
                    pick(0);
                    refresh();
                  },
                },
              );
            }}
          >
            <label>
              Reported figure
              <select
                className="field w-full"
                value={choice}
                onChange={(e) => pick(+e.target.value)}
              >
                {deal.claims.map((x, i) => (
                  <option key={i} value={i}>
                    {x.fileName} · {x.metric} · {x.claim.toLocaleString()}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid sm:grid-cols-2 gap-3">
              <label>
                Verified {claim.metric} · same period
                <input
                  type="number"
                  name="amount"
                  className="field w-full"
                  min={0.01}
                  step="any"
                  required
                />
              </label>
              <label>
                Independent record and period
                <input
                  className="field w-full"
                  required
                  name="source"
                  maxLength={1500}
                />
              </label>
            </div>
            <label className="block">
              <input type="checkbox" required /> I checked this figure against a
              separate source for the same period.
            </label>
            <Btn disabled={!deal.broker || save.isPending}>
              Record verification
            </Btn>
            <p role="status">
              {save.isSuccess
                ? "Verification saved."
                : save.isError
                  ? (save.error as any).data?.error || "Could not save."
                  : ""}
            </p>
          </form>
        )}
      </section>
      <section className={panel}>
        <h2 className="font-display text-xl">Broker accuracy · all deals</h2>
        <p>
          Score = 100 minus mean absolute percentage error, floored at zero.
          Uses the latest verification per named broker, property and metric. At
          least three properties required. These are user-verified figures, not
          a judgment about intent.
        </p>
        {!scores.length && <p>No independent checks recorded.</p>}
        {scores.map((x) => (
          <p key={x.name}>
            <b>{x.name}</b> · {x.n} properties · {x.count} checks ·{" "}
            {pct(x.error)} error ·{" "}
            {x.score == null ? "Insufficient history" : `${x.score}/100`}
          </p>
        ))}
        {data.evidence.map((x) => (
          <div key={x.id} className="border-t border-border pt-2 break-words">
            <b>
              {x.broker} · {x.name}
            </b>{" "}
            · {date(x.at)}
            <p>
              {x.fileName} · {x.metric} {x.claim.toLocaleString()} reported /{" "}
              {x.verified.toLocaleString()} verified ·{" "}
              {pct(100 * (x.claim / x.verified - 1))} difference
            </p>
            <p>{x.source}</p>
          </div>
        ))}
      </section>
    </>
  );
}
