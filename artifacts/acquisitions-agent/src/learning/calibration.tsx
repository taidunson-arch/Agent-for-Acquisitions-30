import {
  useGetCalibration,
  type RiskScenario,
  type CalibrationPoint,
} from "@workspace/api-client-react";
import { Btn } from "../components/ui-kit";
import { defaults } from "../risk/report";
import { cities } from "../lib/market";
import { Link } from "wouter";
export function Calibration({
  city,
  id,
  form,
  apply,
}: {
  city: string;
  id?: string;
  form?: RiskScenario;
  apply?: (v: RiskScenario, points: CalibrationPoint[]) => void;
}) {
  const q = useGetCalibration(city, { query: { staleTime: 3600000 } });
  const data = q.data;
  const usable = data?.series.filter((x) => x.usable) ?? [];
  return (
    <section className="panel p-4 space-y-3 text-sm">
      <div className="flex flex-wrap justify-between gap-3 items-center">
        <h2 className="font-display text-xl">
          Historical volatility · {cities[city as keyof typeof cities]}
        </h2>
        {id && (
          <Link
            className="text-xs underline"
            href={"/risk/" + id + "?history=1"}
          >
            Review in Risk →
          </Link>
        )}
      </div>
      {q.isLoading ? (
        <p role="status">Loading annual observations…</p>
      ) : q.isError ? (
        <button type="button" onClick={() => q.refetch()}>
          History unavailable · Retry
        </button>
      ) : (
        <>
          {data?.warnings.map((x) => (
            <p key={x} className="text-signal">
              {x}
            </p>
          ))}
          <div className="md:hidden divide-y divide-border">
            {data?.series.map((x) => (
              <div className="py-3 space-y-1 text-xs" key={x.metric}>
                <div className="flex justify-between gap-2">
                  <b>{x.label}</b>
                  <strong className="num whitespace-nowrap">
                    {x.sigma.toFixed(2)} {x.unit}
                  </strong>
                </div>
                <div>
                  {form ? "Input" : "Default"}:{" "}
                  {(form ?? defaults)[x.metric as keyof typeof defaults]}{" "}
                  {x.unit} · {x.count} changes{x.usable ? "" : " · excluded"}
                </div>
                <div>
                  {x.start} – {x.end} ·{" "}
                  <a
                    className="underline"
                    target="_blank"
                    rel="noreferrer"
                    href={x.url}
                  >
                    {x.source} ↗
                  </a>
                </div>
              </div>
            ))}
          </div>
          <div className="hidden md:block overflow-auto">
            <table className="dt w-full whitespace-nowrap">
              <thead>
                <tr>
                  {[
                    "Series",
                    "Period",
                    "Changes",
                    form ? "Input" : "Default",
                    "Historical σ",
                    "Source",
                  ].map((x) => (
                    <th key={x}>{x}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data?.series.map((x) => (
                  <tr key={x.metric}>
                    <td>{x.label}</td>
                    <td>
                      {x.start} – {x.end}
                    </td>
                    <td>{x.count}</td>
                    <td>
                      {(form ?? defaults)[x.metric as keyof typeof defaults]}{" "}
                      {x.unit}
                    </td>
                    <td className="font-bold">
                      {x.sigma.toFixed(2)} {x.unit}
                      {!x.usable ? " · excluded" : ""}
                    </td>
                    <td>
                      <a
                        href={x.url}
                        className="underline"
                        target="_blank"
                        rel="noreferrer"
                      >
                        {x.source} ↗
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {apply && form && (
            <Btn
              type="button"
              disabled={!usable.length}
              onClick={() =>
                apply(
                  {
                    ...form,
                    ...Object.fromEntries(
                      usable.map((x) => [x.metric, x.sigma]),
                    ),
                  },
                  usable,
                )
              }
            >
              Copy {usable.length} estimates to inputs
            </Btn>
          )}
        </>
      )}
      <p className="text-xs leading-relaxed text-muted-foreground">
        Sample standard deviation of up to ten annual changes, using the last
        available observation in the same calendar month each year. At least
        five adjacent-year pairs required. Metro rent growth, state vacancy
        changes and Treasury changes are proxies for persistent shocks, not
        property forecasts. Expenses, exit caps and correlations remain
        assumptions. Current revised data are excluded from historical decision
        replay.
      </p>
    </section>
  );
}
