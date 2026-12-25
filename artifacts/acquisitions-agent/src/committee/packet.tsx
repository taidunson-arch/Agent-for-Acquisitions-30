import { createPortal } from "react-dom";
import type {
  CommitteeCase,
  CommitteeEvent,
  AuditRow,
} from "@workspace/api-client-react";
import { usd, pct, mult } from "../lib/fmt";
const number = (x: number) =>
  x.toLocaleString("en-US", { maximumFractionDigits: 5 });
export function Table({
  head,
  rows,
}: {
  head: string[];
  rows: (string | number)[][];
}) {
  return (
    <div className="overflow-auto">
      <table className="dt w-full">
        <thead>
          <tr>
            {head.map((x) => (
              <th key={x}>{x}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((v, j) => (
                <td
                  key={j}
                  className={
                    v === "Fail"
                      ? "text-signal font-bold"
                      : "!whitespace-normal [overflow-wrap:anywhere]"
                  }
                >
                  {v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Checks({ rows }: { rows: AuditRow[] }) {
  return (
    <Table
      head={[
        "Metric",
        "Reconciliation",
        "ACQ",
        "Reference",
        "Tolerance",
        "Result",
      ]}
      rows={rows.map((x) => [
        x.label,
        x.formula,
        number(x.reported),
        number(x.expected),
        x.tolerance,
        x.pass ? "Pass" : "Fail",
      ])}
    />
  );
}
export function Sources({ file }: { file: CommitteeCase }) {
  return (
    <>
      <p>
        Verified means a user recorded an independent comparison in Learning. A
        matching document alone is broker-reported. Inputs without a matching
        source are treated as estimates.
      </p>
      <Table
        head={["Input", "Value", "Evidence", "Source"]}
        rows={file.sources.map((x) => [x.label, x.value, x.status, x.source])}
      />
    </>
  );
}
export function Benchmarks({ file }: { file: CommitteeCase }) {
  return (
    <>
      <p>
        Original Apartment Acquisition Model v2.5 · Property Returns. ACQ
        recalculates IRR and equity multiple from the saved Excel cash flows,
        not from a new Excel run. This tests return calculations, not the
        workbook’s rent or cost projections.
      </p>
      <Checks rows={file.benchmarks} />
    </>
  );
}
export function Economics({ file }: { file: CommitteeCase }) {
  const { deal: d, box } = file,
    r = d.report,
    m = r.metrics;
  return (
    <>
      <p>{r.verdictLine}</p>
      <Table
        head={["Measure", "At ask", "Policy / limit"]}
        rows={[
          [
            "Asking price",
            usd(d.assumptions.askingPrice, false),
            usd(m.ceilingOffer, false) + " maximum",
          ],
          [
            "Total basis",
            usd(m.totalDevelopmentCost, false),
            usd(m.totalEquity, false) + " equity",
          ],
          [
            "Senior debt",
            usd(m.seniorLoan, false),
            r.debtSizing.bindingConstraint,
          ],
          [
            "Levered IRR",
            pct(m.leveredIrrPct, 2),
            pct(box.minLeveredIrrPct, 2),
          ],
          [
            "Equity multiple",
            mult(m.equityMultiple),
            mult(box.minEquityMultiple),
          ],
          [
            "Year 1 DSCR",
            m.seniorLoan ? mult(m.year1Dscr) : "No debt",
            mult(box.minDscr),
          ],
          [
            "Yield spread",
            m.devSpreadBps + " bps",
            box.minDevSpreadBps + " bps",
          ],
        ]}
      />
      <p>
        Year 1 NOI {usd(m.year1Noi, false)} ÷ total cost ={" "}
        <b>{pct(m.goingInCapPct, 2)}</b> (ACQ). Dividing by purchase price
        instead gives{" "}
        <b>{pct((100 * m.year1Noi) / d.assumptions.askingPrice, 2)}</b> (Excel
        H7 convention).
      </p>
      <h3>Annual cash flow · USD</h3>
      <Table
        head={[
          "Year",
          "EGI",
          "Expenses",
          "Reserves",
          "NOI",
          "Debt service",
          "Levered CF",
        ]}
        rows={r.cashFlows.map((x) => [
          x.year,
          ...[
            x.egi,
            x.opex,
            x.capexReserves,
            x.noi,
            x.debtService,
            x.totalLeveredCf,
          ].map(number),
        ])}
      />
      <h3>Scenario comparison</h3>
      <Table
        head={[
          "Case",
          "Rent growth",
          "Exit cap",
          "Levered IRR",
          "Multiple",
          "Coverage",
        ]}
        rows={r.scenarios.map((x) => [
          x.name,
          pct(x.rentGrowthPct, 2),
          pct(x.exitCapPct, 2),
          pct(x.leveredIrrPct, 2),
          mult(x.equityMultiple),
          mult(x.dscr),
        ])}
      />
      <h3>Document reconciliation</h3>
      <Table
        head={["Measure", "OM", "Rent roll", "T-12", "Finding"]}
        rows={r.reconciliation.map((x) => [
          x.field,
          x.omValue ?? "—",
          x.rentRollValue ?? "—",
          x.t12Value ?? "—",
          x.note,
        ])}
      />
    </>
  );
}
export function History({ events }: { events: CommitteeEvent[] }) {
  return (
    <>
      {events.length ? (
        events.map((e) => (
          <p key={e.id} className="border-t py-2 break-words">
            <b>
              {e.role} · {e.action}
            </b>{" "}
            · {e.at} · {e.actor}
            <br />
            {e.note}
          </p>
        ))
      ) : (
        <p>No signatures for this revision.</p>
      )}
    </>
  );
}
export function Packet({
  file,
  events,
  status,
}: {
  file: CommitteeCase;
  events: CommitteeEvent[];
  status: string;
}) {
  const d = file.deal;
  return createPortal(
    <div className="ic-print">
      <h4>ACQ / 4.0 · INVESTMENT COMMITTEE · {status}</h4>
      <h1>{d.dealName}</h1>
      <p>
        {d.address} · {d.market} · {d.assumptions.units} units
      </p>
      <p>
        {file.version} · {file.box.name} / {file.box.versionTag} ·{" "}
        {d.report.generatedAt}
        <br />
        {file.revision}
      </p>
      <h2>
        {d.report.verdict} · {status}
      </h2>
      {file.blocks.map((x) => (
        <p key={x}>{x}</p>
      ))}
      <Economics file={file} />
      <h2>Decision record</h2>
      <History events={events} />
      <h2>Input quality</h2>
      <Sources file={file} />
      <h2>Financial checks</h2>
      <Checks rows={file.checks} />
      <h2>Excel controls</h2>
      <Benchmarks file={file} />
    </div>,
    document.body,
  );
}
