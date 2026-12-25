import { useState, useEffect } from "react";
import { Link, useParams } from "wouter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getDeal,
  getExecution,
  saveExecution,
  type DealDetail,
  type ExecutionFile,
} from "@workspace/api-client-react";
import { PageHead } from "../components/shell";
import { Btn } from "../components/ui-kit";
import { Negotiation } from "../execution/negotiation";
import { Closing, Broker, Actuals } from "../execution/operations";
import { money, termsIssue, today, blockers } from "../execution/common";
export default function Execution() {
  const { id = "" } = useParams<{ id: string }>();
  const q = useQuery({
    queryKey: ["execution", id],
    queryFn: async () => {
      const [deal, file] = await Promise.all([getDeal(id), getExecution(id)]);
      return { deal, file };
    },
    gcTime: 0,
    retry: 1,
  });
  if (q.isError)
    return (
      <p>
        Could not load this deal.{" "}
        <button className="underline" onClick={() => q.refetch()}>
          Retry
        </button>
      </p>
    );
  return q.data ? (
    <Workspace key={id} {...q.data} />
  ) : (
    <p>Loading execution file…</p>
  );
}
function Workspace({
  file: initial,
  deal,
}: {
  file: ExecutionFile;
  deal: DealDetail;
}) {
  const qc = useQueryClient();
  const [saved, commit] = useState(initial),
    [file, set] = useState(initial),
    [tab, select] = useState(
      new URLSearchParams(location.search).has("actuals") ? 3 : 0,
    ),
    [busy, start] = useState(false),
    [notice, show] = useState("");
  const dirty = file !== saved;
  useEffect(() => {
    if (!dirty) return;
    const unload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    const click = (e: MouseEvent) => {
      if (
        (e.target as HTMLElement).closest("a[href]") &&
        !confirm("Leave without saving execution edits?")
      ) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("beforeunload", unload);
      document.removeEventListener("click", click, true);
    };
  }, [dirty]);
  const props = {
    file,
    deal,
    set: (x: ExecutionFile) => {
      set(x);
      show("");
    },
  };
  const { plan, checklist } = file;
  const open = checklist.filter((x) => x.status !== "cleared");
  const unfinished = blockers(file, deal);
  const overdue = [
    ...open.map((x) => x.dueDate),
    ...unfinished.map((x) => x.due),
  ].filter((x) => x && x < today()).length;
  async function save(lock = false) {
    const issue = termsIssue(plan.terms);
    if (issue) return show(issue);
    if (
      !Number.isFinite(plan.deposit) ||
      plan.deposit < 0 ||
      plan.deposit > plan.terms.price
    )
      return show("Check the earnest money amount.");
    if (
      plan.actuals.some((x) =>
        Object.values(x).some((n) => !Number.isFinite(n) || n < 0),
      )
    )
      return show("Complete all four actuals fields for each recorded year.");
    if (
      lock &&
      !confirm(
        "Permanently lock the saved deal projection and save current execution edits?",
      )
    )
      return;
    start(true);
    show("");
    try {
      const x = await saveExecution(deal.id, {
        revision: file.revision,
        plan,
        checklist,
        lock,
      });
      commit(x);
      set(x);
      qc.setQueryData(["execution", deal.id], { deal, file: x });
      qc.invalidateQueries({
        refetchType: "none",
        predicate: (q) => q.queryKey[0] !== "execution",
      });
      show(lock ? "Baseline locked." : "Execution saved.");
    } catch (e) {
      show(
        (e as any)?.data?.error || "Could not save. Your edits are still here.",
      );
    } finally {
      start(false);
    }
  }
  return (
    <>
      <Link href={"/deals/" + deal.id} className="text-xs underline">
        ← Deal workbench
      </Link>
      <PageHead
        title="Deal execution"
        kicker={deal.report.refNo + " · " + deal.market}
        subtitle={deal.dealName}
      >
        <span className="text-xs">
          {dirty
            ? "Unsaved changes"
            : file.lockedAt
              ? "Baseline locked"
              : "Saved underwriting"}
        </span>
        <Btn
          variant="line"
          disabled={busy || !dirty}
          onClick={() => {
            if (confirm("Discard unsaved execution edits?")) props.set(saved);
          }}
        >
          Discard
        </Btn>
        <Btn disabled={busy || !dirty} onClick={() => save()}>
          {busy ? "Saving…" : "Save execution"}
        </Btn>
      </PageHead>
      {notice && (
        <div role="status" className="panel p-3 mb-3 text-sm">
          {notice}{" "}
          {notice.includes("Reload") && (
            <button className="underline" onClick={() => location.reload()}>
              Reload file
            </button>
          )}
        </div>
      )}
      <div className="obsidian-band grid grid-cols-2 xl:grid-cols-4 mb-4">
        {[
          ["Seller ask", money(deal.assumptions.askingPrice)],
          ["Underwritten ceiling", money(deal.report.metrics.ceilingOffer)],
          ["Open diligence", open.length],
          ["Overdue items", overdue],
        ].map(([label, v]) => (
          <div key={label} className="p-4 border-r border-white/15">
            <div className="eyebrow !text-white/70">{label}</div>
            <div className="num text-gold text-xl mt-1">{v}</div>
          </div>
        ))}
      </div>
      <fieldset disabled={busy} className="min-w-0">
        <nav className="flex flex-wrap gap-1 mb-4">
          {[
            "Negotiation & capital",
            "Diligence & closing",
            "Broker drafts",
            "Operating results",
          ].map((x, i) => (
            <Btn
              key={x}
              aria-pressed={tab === i}
              variant={tab === i ? "ink" : "line"}
              onClick={() => select(i)}
            >
              {x}
            </Btn>
          ))}
        </nav>
        <div hidden={tab !== 0}>
          <Negotiation {...props} />
        </div>
        {tab === 1 && <Closing {...props} />}
        {tab === 2 && <Broker {...props} />}
        {tab === 3 && <Actuals {...props} lock={() => save(true)} />}
      </fieldset>
    </>
  );
}
