import { useState } from "react";
import {
  useReviewDeal,
  type AnalystReview,
  type AnalystInput,
} from "@workspace/api-client-react";
import { ArrowRight, ScanSearch, Check, Download } from "lucide-react";
import { Btn } from "./ui-kit";

type Mode = AnalystInput["mode"];
const modes = {
  screening: [
    "Acquisition screen",
    "What limits our offer?",
    "Buy box, bid constraints and portfolio exposure",
  ],
  sources: [
    "Forensic review",
    "Which broker claims need verification?",
    "Document extracts, reconciliation and itemized expenses",
  ],
  debt: [
    "Debt analysis",
    "Where is coverage tightest?",
    "Loan limits, debt service and replacement financing",
  ],
  market: [
    "Market research",
    "Do the comps support our rent assumptions?",
    "Saved comps and dated public evidence where available",
  ],
  downside: [
    "Downside risk",
    "What could break the investment case?",
    "Bear scenario, cash shortfalls and capital calls",
  ],
  committee: [
    "IC brief",
    "What evidence could change the investment case?",
    "Independent synthesis of the saved deal, not previous AI opinions",
  ],
} as const satisfies Record<Mode, readonly string[]>;
const order = Object.keys(modes) as Mode[];
type Note = { report: AnalystReview; focus: string };
function download(notes: Partial<Record<Mode, Note>>, name: string) {
  const lines = [
    name,
    "AI working notes · Verify cited evidence · Not an investment decision",
  ];
  for (const mode of order) {
    const note = notes[mode];
    if (!note) continue;
    lines.push("", modes[mode][0].toUpperCase(), note.report.asOf, note.focus);
    for (const f of note.report.findings)
      lines.push(
        "",
        f.title,
        f.assessment,
        "Next: " + f.action,
        ...f.evidence.map((e) => "• " + e),
      );
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" }),
  );
  link.download = "ACQ-analyst-notes.txt";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
export function DealAnalyst({
  id,
  unsaved,
  name,
}: {
  id: string;
  unsaved: boolean;
  name: string;
}) {
  const [mode, setMode] = useState<Mode>("screening");
  const [notes, setNotes] = useState<Partial<Record<Mode, Note>>>({});
  const [questions, setQuestions] = useState<Partial<Record<Mode, string>>>({});
  const question = questions[mode] ?? "";
  const run = useReviewDeal();
  const note = notes[mode],
    report = note?.report;
  const count = Object.values(notes).filter(Boolean).length;
  return (
    <section
      className="panel mb-5 border-l-[3px] border-l-gold"
      aria-label="Deal analyst"
      id="analysts"
    >
      <div className="flex flex-wrap gap-3 items-center p-4">
        <ScanSearch size={20} className="text-signal" />
        <strong className="font-mono uppercase tracking-wider text-xs">
          Deal analysts
        </strong>
        <span className="eyebrow ml-auto">
          {count} / 6 reviewed · this session
        </span>
        {count > 0 && !unsaved && (
          <Btn variant="line" onClick={() => download(notes, name)}>
            <Download size={14} />
            Download notes
          </Btn>
        )}
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 border-y border-border">
        {order.map((k, i) => (
          <button
            type="button"
            aria-pressed={mode === k}
            key={k}
            disabled={run.isPending}
            onClick={() => {
              run.reset();
              setMode(k);
            }}
            className={`text-left px-3 py-3 border-r border-b border-border text-[13px] font-semibold ${mode === k ? "bg-ink text-card" : "hover:bg-muted/70"}`}
          >
            <span className="flex justify-between mb-1 font-mono text-[10px] tracking-widest opacity-75">
              0{i + 1}
              {notes[k] && <Check size={14} />}
            </span>
            {modes[k][0]}
          </button>
        ))}
      </div>
      <p className="px-4 pt-3 text-sm text-muted-foreground">
        {modes[mode][2]}
      </p>
      <form
        className="flex flex-wrap gap-3 px-4 py-3 items-center"
        onSubmit={(e) => {
          e.preventDefault();
          if (run.isPending || unsaved) return;
          const focus = question.trim();
          run.mutate(
            { id, data: { mode, question: focus } },
            {
              onSuccess: (report) =>
                setNotes((old) => ({ ...old, [mode]: { report, focus } })),
            },
          );
        }}
      >
        <input
          className="field flex-1 min-w-[210px] !text-sm"
          aria-label="Optional focus question"
          placeholder={modes[mode][1]}
          maxLength={400}
          disabled={run.isPending}
          value={question}
          onChange={(e) => {
            run.reset();
            setQuestions({ ...questions, [mode]: e.target.value });
          }}
        />
        <Btn type="submit" disabled={run.isPending || unsaved}>
          {run.isPending
            ? "Reviewing…"
            : report
              ? "Run again"
              : "Run AI review"}{" "}
          <ArrowRight size={14} />
        </Btn>
      </form>
      {unsaved ? (
        <p className="px-4 pb-3 text-sm text-signal">
          Save or reset your assumptions to review the saved deal.
        </p>
      ) : (
        <div aria-live="polite">
          {run.isPending && (
            <p className="px-4 pb-3 text-sm">
              Checking the saved deal and matching findings to sources…
            </p>
          )}
          {run.isError && (
            <p role="alert" className="px-4 pb-3 text-sm text-signal">
              {(run.error as { status?: number }).status === 429
                ? "Analyst busy. Retry in a minute."
                : "Could not generate a cited review. Please retry."}
            </p>
          )}
          {report && (
            <div className="border-t border-ink/40 px-4 pb-3">
              <div className="flex justify-between items-center py-2">
                <span className="eyebrow">
                  {modes[mode][0]} · Saved deal as of{" "}
                  {new Date(report.asOf).toLocaleString()} · Read only
                </span>
                <Btn
                  variant="ghost"
                  onClick={() => {
                    setNotes({ ...notes, [mode]: undefined });
                    run.reset();
                  }}
                >
                  Dismiss
                </Btn>
              </div>
              {note && (
                <p className="mb-3 text-xs text-muted-foreground">
                  {note.focus
                    ? `Reviewed question: ${note.focus}`
                    : "General review"}
                  {note.focus !== question.trim()
                    ? " · Run again to review your new question."
                    : ""}
                </p>
              )}
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {report.findings.map((f, i) => (
                  <article
                    key={i}
                    className="border-t-2 border-gold pt-3 text-sm leading-relaxed break-words min-w-0"
                  >
                    <h3 className="font-semibold text-base leading-snug mb-2">
                      {f.title}
                    </h3>
                    <p>{f.assessment}</p>
                    <p className="mt-2">
                      <strong className="text-signal">Next: </strong>
                      {f.action}
                    </p>
                    <details className="mt-3">
                      <summary className="cursor-pointer text-xs font-mono uppercase tracking-wider">
                        Evidence ({f.evidence.length})
                      </summary>
                      {f.evidence.map((text, j) => (
                        <p
                          key={j}
                          className="border-t border-border py-2 text-xs leading-relaxed [overflow-wrap:anywhere]"
                        >
                          {text.split(/(https:\/\/[^\s]+)/).map((part, n) =>
                            part.startsWith("https://") &&
                            /^https:\/\/(fred\.stlouisfed\.org|www\.zillow\.com|maps\.wakegov\.com|traded\.co|tbbwmag\.com|www\.realistcapital\.com)\//.test(
                              part,
                            ) ? (
                              <a
                                key={n}
                                href={part}
                                target="_blank"
                                rel="noreferrer"
                                className="underline"
                              >
                                Open source
                              </a>
                            ) : (
                              part
                            ),
                          )}
                        </p>
                      ))}
                    </details>
                  </article>
                ))}
              </div>
              <p className="mt-4 text-xs text-muted-foreground">
                AI interpretation only. Verify citations before relying on a
                finding. This review does not change the deal or verdict.
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
