import {useIdentity} from "../access/identity";
import { useState } from "react";
import { Link, useParams, useSearch } from "wouter";
import { useGetLearning } from "@workspace/api-client-react";
import { PageHead } from "../components/shell";
import { Btn } from "../components/ui-kit";
import { RefreshCw } from "lucide-react";
import { cities, marketKey } from "../lib/market";
import { Calibration } from "../learning/calibration";
import { Decisions, Accuracy, Brokers } from "../learning/reviews";
import { Policies } from "../learning/policies";
import { accuracy, panel } from "../learning/model";
const tabs = [
  "Calibration",
  "Accuracy",
  "Broker checks",
  "Decision replay",
  "Policy versions",
];
export default function Learning() {
  const {role}=useIdentity();
  const q = useGetLearning({ query: { staleTime: 10000 } });
  const { id } = useParams<{ id: string }>();
  const [tab, select] = useState(
    new URLSearchParams(useSearch()).has("decision") ? 3 : 0,
  );
  const [focus, choose] = useState(id);
  const [city, pick] = useState("");
  const data = q.data;
  if (q.isError)
    return (
      <button onClick={() => q.refetch()}>
        Could not load evidence. Retry
      </button>
    );
  if (!data) return <p>Loading investment history…</p>;
  const deal = data.deals.find((d) => d.id === focus) ?? data.deals[0];
  const mapped = deal && marketKey(deal.market);
  const region = city || mapped || "raleigh";
  const rows = accuracy(data.deals);
  return (
    <>
      <PageHead
        title="Investment learning"
        kicker="Research · Feedback & governance"
        subtitle="Review assumptions against historical evidence before changing a rule."
      >
        {deal && (
          <select
            className="field !w-auto max-w-full"
            aria-label="Deal"
            value={deal.id}
            onChange={(e) => {
              choose(e.target.value);
              pick("");
            }}
          >
            {data.deals.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        )}
        <Btn variant="line" disabled={q.isFetching} onClick={() => q.refetch()}>
          <RefreshCw size={14} />
          Refresh
        </Btn>
      </PageHead>
      <div className="grid grid-cols-2 xl:grid-cols-4 obsidian-band mb-4">
        {[
          ["Locked projections", data.deals.filter((d) => d.lockedAt).length],
          ["Property-years", rows.length],
          ["Broker checks", data.evidence.length],
          ["Decisions", data.decisions.length],
        ].map(([k, v]) => (
          <div className="p-4 border-r border-white/15" key={k}>
            <div className="eyebrow !text-white/75">{k}</div>
            <div className="num text-gold mt-1 text-2xl">{v}</div>
          </div>
        ))}
      </div>
      <nav className="flex flex-wrap gap-1 mb-4">
        {(role==="admin"?tabs:tabs.slice(0,4)).map((t, i) => (
          <Btn
            key={t}
            variant={i === tab ? "ink" : "line"}
            aria-pressed={i === tab}
            onClick={() => select(i)}
          >
            {t}
          </Btn>
        ))}
      </nav>
      <div key={deal?.id} className="space-y-4">
        {tab === 0 ? (
          <>
            <div className="flex gap-3 items-center flex-wrap text-sm">
              <label>
                Research market{" "}
                <select
                  className="field !w-auto"
                  value={region}
                  onChange={(e) => pick(e.target.value)}
                >
                  {Object.entries(cities).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              {region !== mapped &&
                "Reference only · not the selected deal’s market"}
            </div>
            <Calibration
              city={region}
              id={mapped === region ? deal.id : undefined}
            />
            <section className={panel}>
              <h2 className="font-display text-xl">
                Build the evidence record
              </h2>
              <p>
                Record why you pursued, repriced or rejected a deal before
                outcomes are known. Lock its operating forecast in Execution,
                then enter actuals to measure forecast errors.
              </p>
              <div className="flex flex-wrap gap-2">
                <Btn onClick={() => select(3)}>Record decision</Btn>
                {deal && (
                  <Link
                    href={"/execution/" + deal.id + "?actuals=1"}
                    className="underline self-center"
                  >
                    Operating results →
                  </Link>
                )}
              </div>
            </section>
          </>
        ) : !deal ? (
          <Link className="underline" href="/pipeline">
            Add a deal to start learning.
          </Link>
        ) : tab === 1 ? (
          <Accuracy data={data} />
        ) : tab === 2 ? (
          <Brokers data={data} deal={deal} />
        ) : tab === 3 ? (
          <Decisions data={data} deal={deal} />
        ) : (
          <Policies data={data} deal={deal} />
        )}
      </div>
    </>
  );
}
