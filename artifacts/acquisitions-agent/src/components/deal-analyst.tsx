import { useState } from "react";
import { useReviewDeal, type AnalystInput } from "@workspace/api-client-react";
import { ArrowRight, ScanSearch } from "lucide-react";
import { Btn } from "./ui-kit";

const modes = {
  committee: ["IC brief", "What could change the investment case?"],
  sources: ["Source check", "Which broker claims need verification?"],
  downside: ["Downside review", "What puts returns at risk?"],
} as const;
export function DealAnalyst({ id, unsaved }: { id: string; unsaved: boolean }) {
  const [mode, setMode] = useState<AnalystInput["mode"]>("committee");
  const [question, setQuestion] = useState("");
  const run = useReviewDeal();
  const report = run.data;
  return (
    <section
      className="panel mb-5 border-l-[3px] border-l-gold"
      aria-label="Deal analyst"
    >
      <form
        className="flex flex-wrap gap-3 p-3 items-center"
        onSubmit={(e) => {
          e.preventDefault();
          if (!run.isPending && !unsaved)
            run.mutate({ id, data: { mode, question: question.trim() } });
        }}
      >
        <div className="flex items-center gap-2 mr-1">
          <ScanSearch size={20} className="text-signal" />
          <strong className="font-mono uppercase tracking-wider text-xs">
            Deal analyst
          </strong>
        </div>
        <select
          className="field !w-auto !text-sm"
          aria-label="Review type"
          disabled={run.isPending}
          value={mode}
          onChange={(e) => {
            run.reset();
            setMode(e.target.value as AnalystInput["mode"]);
          }}
        >
          {Object.entries(modes).map(([key, [label]]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        <input
          className="field flex-1 min-w-[210px] !text-sm"
          aria-label="Optional focus question"
          placeholder={modes[mode][1]}
          maxLength={400}
          disabled={run.isPending}
          value={question}
          onChange={(e) => {
            run.reset();
            setQuestion(e.target.value);
          }}
        />
        <Btn type="submit" disabled={run.isPending || unsaved}>
          {run.isPending ? "Reviewing…" : "Run AI review"}{" "}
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
                <Btn variant="ghost" onClick={() => run.reset()}>
                  Dismiss
                </Btn>
              </div>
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
                          className="border-t border-border py-2 text-xs leading-relaxed"
                        >
                          {text}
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
