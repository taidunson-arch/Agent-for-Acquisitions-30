import {usePrivateKey} from "../access/identity";
import { useState } from "react";
import { Link } from "wouter";
import { Bookmark } from "lucide-react";
import { usd, pct } from "../lib/fmt";
import type { Rank, allocate } from "./allocate";
type Baseline = {
  id: string;
  date: string;
  ask: number;
  ceiling: number;
  changes: (number | null)[];
};

export function useWatch() {
  const key=usePrivateKey("acq.strategy.watch.v1");
  const [saved, save] = useState<Baseline[]>(() => {
    try {
      const a = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(a)
        ? a.filter((x) => x?.id && Array.isArray(x.changes))
        : [];
    } catch {
      return [];
    }
  });
  const [failed, error] = useState(false);
  function update(list: Baseline[]) {
    try {
      localStorage.setItem(key, JSON.stringify(list));
      save(list);
      error(false);
    } catch {
      error(true);
    }
  }
  return { saved, failed, update };
}
type Watch = ReturnType<typeof useWatch>;
type Decision = ReturnType<typeof allocate>["decisions"][number];
function snapshot({ r, local }: Decision) {
  return {
    id: r.id,
    date: new Date().toLocaleDateString(),
    ask: r.ask,
    ceiling: r.ceiling,
    changes: local?.changes ?? [],
  };
}
export function Star({ watch, item }: { watch: Watch; item: Decision }) {
  const on = watch.saved.some((x) => x.id === item.r.id);
  return (
    <button
      className="p-1"
      aria-pressed={on}
      aria-label={"Watch " + item.r.name}
      onClick={() =>
        watch.update(
          on
            ? watch.saved.filter((x) => x.id !== item.r.id)
            : [...watch.saved, snapshot(item)],
        )
      }
    >
      <Bookmark className={on ? "fill-gold" : ""} size={17} />
    </button>
  );
}
export function Watchlist({
  watch,
  decisions,
}: {
  watch: Watch;
  decisions: Decision[];
}) {
  return (
    <section className="panel p-4 space-y-3 text-sm">
      <h2 className="font-display text-xl">
        Acquisition watchlist · {watch.saved.length}
      </h2>
      <p className="text-muted-foreground text-xs">
        Bookmark a deal to compare its asking price, ceiling and market trends
        with a snapshot on this browser. Rechecked when you open or refresh
        Strategy. No background alerts.
      </p>
      {watch.saved.map((b) => {
        const d = decisions.find((x) => x.r.id === b.id);
        const r = d?.r;
        const changes =
          d?.local?.changes
            .map((v, i) => {
              const prev = b.changes[i];
              if (prev == null || v == null) return "";
              return Math.abs(v - prev) >= 0.01
                ? `${["Jobs", "Rent", "Population", "Permits"][i]} YoY ${pct(prev, 2)} → ${pct(v, 2)}`
                : "";
            })
            .filter(Boolean) ?? [];
        const revisit =
          r &&
          ((b.ask > b.ceiling && r.ask <= r.ceiling) ||
            r.ask < b.ask ||
            r.ceiling > b.ceiling ||
            d?.local?.changes.some(
              (v, i) =>
                v != null &&
                b.changes[i] != null &&
                (v - b.changes[i]) * (i === 3 ? -1 : 1) >= 0.5,
            ));
        return (
          <div
            key={b.id}
            className="border-t border-border pt-3 flex flex-wrap gap-3 items-center"
          >
            <div className="flex-1 min-w-[180px]">
              {r ? (
                <>
                  <Link className="underline" href={"/deals/" + r.id}>
                    {r.name}
                  </Link>{" "}
                  ·{" "}
                  <b>
                    {revisit
                      ? "Revisit"
                      : changes.length ||
                          r.ask !== b.ask ||
                          r.ceiling !== b.ceiling
                        ? "Changed"
                        : "Monitoring"}
                  </b>
                  <p className="text-xs mt-1">
                    Since {b.date} · Ask {usd(b.ask, false)} →{" "}
                    {usd(r.ask, false)} · Ceiling {usd(b.ceiling, false)} →{" "}
                    {usd(r.ceiling, false)}
                  </p>
                  <p className="text-xs">
                    {changes.join(" · ") ||
                      (!d?.local || d.local.score == null
                        ? "Market data incomplete"
                        : "")}
                  </p>
                </>
              ) : (
                "No longer active · " + b.id
              )}
            </div>
            {d && (
              <button
                className="underline"
                onClick={() =>
                  watch.update(
                    watch.saved.map((x) => (x.id === b.id ? snapshot(d) : x)),
                  )
                }
              >
                Reset baseline
              </button>
            )}
            <button
              className="underline"
              onClick={() =>
                watch.update(watch.saved.filter((x) => x.id !== b.id))
              }
            >
              Remove
            </button>
          </div>
        );
      })}
    </section>
  );
}
