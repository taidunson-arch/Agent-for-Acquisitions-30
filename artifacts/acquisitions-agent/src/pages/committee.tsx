import {refreshDeal} from "@/lib/refresh";
import { useUpdateDeal } from "@workspace/api-client-react";
import { useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import { useClerk } from "@clerk/react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListDeals,
  useReadCommittee,
  useSignCommittee,
  type CommitteeActionAction,
  type CommitteeFile,
} from "@workspace/api-client-react";
import { Printer, Download, RefreshCw } from "lucide-react";
import { Btn } from "../components/ui-kit";
import { PageHead } from "../components/shell";
import {
  Checks,
  Packet,
  Economics,
  Sources,
  Benchmarks,
  History,
} from "../committee/packet";
import { usd } from "../lib/fmt";
const panel = "panel p-4 space-y-4 text-sm [&_h3]:font-semibold [&_h3]:mt-6";
const names: Record<string, string> = {
  submit: "Submit for review",
  review: "Recommend approval",
  approve: "Approve this revision",
  return: "Return for changes",
};
const labels: Record<string, string> = {
  submit: "Awaiting review",
  review: "Awaiting final approval",
  approve: "Approved",
  return: "Returned",
};
export default function Committee() {
  const list = useListDeals(),
    params = useParams<{ id: string }>(),
    [, go] = useLocation();
  const id = params.id ?? list.data?.[0]?.id ?? "";
  const q = useReadCommittee(id, {
    query: { enabled: !!id, staleTime: 10000, refetchOnWindowFocus: false },
  });
  return (
    <>
      <PageHead
        title="Investment committee"
        kicker="Governance · Review register"
        subtitle="Reconcile the model, review the evidence and sign a specific revision."
      >
        <select
          className="field !w-auto max-w-full"
          aria-label="Deal"
          value={id}
          onChange={(e) => go("/committee/" + e.target.value)}
        >
          {list.data?.map((x) => (
            <option key={x.id} value={x.id}>
              {x.dealName}
            </option>
          ))}
        </select>
        <Btn
          variant="line"
          disabled={q.isFetching || !id}
          onClick={() => q.refetch()}
        >
          <RefreshCw size={14} /> Refresh
        </Btn>
      </PageHead>
      {q.isError || list.isError ? (
        <p>
          Could not load this case.{" "}
          <Link href="/pipeline" className="underline">
            Open pipeline
          </Link>
        </p>
      ) : !id && list.data ? (
        <Link href="/pipeline">Add a deal in Pipeline to start a review.</Link>
      ) : q.data ? (
        <FileView key={id + q.data.current.revision} data={q.data} />
      ) : (
        <p role="status">Checking the saved model…</p>
      )}
    </>
  );
}
function FileView({ data }: { data: CommitteeFile }) {
  const [tab, setTab] = useState(0),
    [revision, pick] = useState("");
  const { current, archive, events } = data;
  const file = archive.find((f) => f.revision === revision) ?? current;
  const historic = file !== current,
    d = file.deal,
    m = d.report.metrics,
    matching = events.filter((x) => x.revision === file.revision),
    latest = matching[0];
  const status =
    (historic ? "Archived · " : "") +
    (latest ? labels[latest.action] : "Draft");
  const passed = (rows: typeof file.checks) =>
    `${rows.filter((x) => x.pass).length} / ${rows.length}`;
  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify({ status, file, events: matching }, null, 2)], {
        type: "application/json",
      }),
    );
    a.download = `ACQ-${d.id}-${file.revision.slice(0, 12)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="font-display text-2xl">{d.dealName}</h2>
          <p className="text-xs text-muted-foreground">
            {file.version} · {file.box.versionTag} ·{" "}
            <span className="num" title={file.revision}>
              {file.revision.slice(0, 12)}
            </span>
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          {archive.length > 0 && (
            <select
              className="field !w-auto"
              aria-label="Revision"
              value={revision}
              onChange={(e) => pick(e.target.value)}
            >
              <option value="">Live revision</option>
              {archive
                .filter(
                  (x, i) =>
                    archive.findIndex((v) => v.revision === x.revision) === i,
                )
                .map((x) => (
                  <option key={x.revision} value={x.revision}>
                    {x.deal.report.generatedAt.slice(0, 10)} ·{" "}
                    {x.revision.slice(0, 8)}
                  </option>
                ))}
            </select>
          )}
          <Btn variant="line" onClick={download}>
            <Download size={15} /> Case JSON
          </Btn>
          <Btn variant="ink" onClick={() => window.print()}>
            <Printer size={15} /> Print / PDF
          </Btn>
        </div>
      </div>
      <div className="obsidian-band grid grid-cols-2 lg:grid-cols-4">
        {[
          ["Formula checks", passed(file.checks)],
          ["Excel controls", passed(file.benchmarks)],
          ["Approval blockers", file.blocks.length],
          ["Offer ceiling", usd(m.ceilingOffer, false)],
        ].map(([key, val]) => (
          <div key={key} className="p-4 border-r border-white/15">
            <div className="eyebrow !text-white/75">{key}</div>
            <div className="num text-gold mt-1 text-lg md:text-2xl">{val}</div>
          </div>
        ))}
      </div>
      <div className="flex gap-1 flex-wrap">
        {[
          "Readiness",
          "Financial checks",
          "Excel controls",
          "Input quality",
          "IC package",
          "Signatures",
        ].map((x, i) => (
          <Btn
            key={x}
            variant={tab === i ? "ink" : "line"}
            onClick={() => setTab(i)}
            aria-pressed={i === tab}
          >
            {x}
          </Btn>
        ))}
      </div>
      {tab === 0 ? (
        <div className="grid lg:grid-cols-[1.3fr_1fr] gap-4">
          <section className={panel}>
            <div className="eyebrow">Decision status · {status}</div>
            <h2 className="font-display text-2xl">
              {file.blocks.length
                ? "Approval blocked"
                : latest?.action === "approve"
                  ? "Signed decision"
                  : "Ready for committee review"}
            </h2>
            {events.length > 0 && !latest && (
              <p className="font-semibold">
                This revision has no signatures. Prior approvals do not carry
                forward.
              </p>
            )}
            {file.blocks.map((x) => (
              <div key={x} className="border-l-2 border-signal pl-3">
                <b>{x}</b>
                {x.includes("price") && (
                  <p className="mt-1">
                    Asking {usd(d.assumptions.askingPrice, false)} ·{" "}
                    {usd(d.assumptions.askingPrice - m.ceilingOffer, false)}{" "}
                    above the ceiling.
                  </p>
                )}
              </div>
            ))}
            {!historic && ["analyst", "admin"].includes(data.role) && (
              <div className="flex flex-wrap gap-4 underline">
                <Link href={"/deals/" + d.id}>Review underwriting →</Link>
                <Link href={"/execution/" + d.id}>Due diligence →</Link>
                <Link href={"/intake/" + d.id}>Source documents →</Link>
              </div>
            )}
            <p className="text-muted-foreground text-xs">
              Passing the math checks does not validate the assumptions or
              authorize an investment.
            </p>
          </section>
          <section className={panel}>
            <h2 className="font-display text-xl">Approval sequence</h2>
            {[
              ["Analyst", "submit"],
              ["Reviewer", "review"],
              ["Approver", "approve"],
            ].map(([role, step], i) => {
              const done =
                matching
                  .slice(
                    0,
                    matching.findIndex((x) => x.action === "submit") + 1,
                  )
                  .some((x) => x.action === step) &&
                latest?.action !== "return";
              return (
                <div key={role} className="border-b pb-3 flex justify-between">
                  <span>
                    0{i + 1} · {role}
                  </span>
                  <span className="eyebrow">{done ? "Signed" : "Pending"}</span>
                </div>
              );
            })}
            <Btn variant="line" onClick={() => setTab(5)}>
              View signatures →
            </Btn>
          </section>
        </div>
      ) : (
        <section className={panel}>
          <h2 className="font-display text-xl">
            {
              [
                "",
                "Financial checks",
                "Excel controls",
                "Input quality",
                "Investment summary",
                "Signatures · " + status,
              ][tab]
            }
          </h2>
          {tab === 1 ? (
            <>
              <p>
                Recalculated from reported inputs and cash flows. Tolerances use
                the displayed unit and allow for rounding. Bid rows test hurdle
                shortfalls at the ceiling.
              </p>
              <Checks rows={file.checks} />
            </>
          ) : tab === 2 ? (
            <Benchmarks file={file} />
          ) : tab === 3 ? (
            <Sources file={file} />
          ) : tab === 4 ? (
            <Economics file={file} />
          ) : (
            <>
              {!historic && <Signing data={data} />}
              <History events={matching} />
            </>
          )}
        </section>
      )}
      <Packet file={file} events={matching} status={status} />
    </div>
  );
}
function Signing({ data }: { data: CommitteeFile }) {
  const { role, current, events, allowed } = data;
  const close = useUpdateDeal();
  const { signOut } = useClerk();
  const [note, setNote] = useState("");
  const qc = useQueryClient(),
    save = useSignCommittee();
  return (
    <div className="space-y-3">
      <p>
        Three distinct verified accounts are required. An analyst can submit a
        blocked case for feedback. The reviewer and approver can return it, but
        cannot waive blockers. Submitted records prevent deal deletion.
      </p>
      {role === "approver" &&
        current.deal.stage === "ic_approved" &&
        events[0]?.action === "approve" &&
        events[0].revision === current.revision && (
          <Btn
            disabled={close.isPending}
            onClick={() => {
              if (confirm("Mark this approved deal closed?"))
                close.mutate(
                  { id: current.deal.id, data: { stage: "closed" } },
                  { onSuccess: () => refreshDeal(qc,current.deal.id) },
                );
            }}
          >
            Mark deal closed
          </Btn>
        )}
      {close.isError && <p>Unable to close. Refresh the signed case.</p>}
      {close.isSuccess && <p>Deal marked closed.</p>}
      {role === "guest" ? (
        <Link
          className="underline font-bold"
          href={
            "/sign-in?redirect_url=" + encodeURIComponent(window.location.href)
          }
        >
          Sign in to participate →
        </Link>
      ) : (
        <>
          <p>
            Role: {role} ·{" "}
            <button
              className="underline"
              onClick={() => signOut({ redirectUrl: import.meta.env.BASE_URL })}
            >
              Sign out
            </button>
          </p>
          {role === "unassigned" && (
            <p>
              Verify your primary email and ask the workspace owner to assign
              your committee role.
            </p>
          )}
        </>
      )}
      {allowed.length > 0 && (
        <>
          <textarea
            className="field w-full"
            aria-label="Decision rationale"
            placeholder="Explain the decision and cite supporting evidence"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={1500}
          />
          <div className="flex gap-2">
            {allowed.map((action) => (
              <Btn
                key={action}
                variant={action === "return" ? "line" : "ink"}
                disabled={!note.trim() || save.isPending}
                onClick={() => {
                  if (
                    !confirm(
                      `${names[action]} for ${current.deal.dealName} · ${current.revision.slice(0, 12)}? This records a permanent signature.`,
                    )
                  )
                    return;
                  save.mutate(
                    {
                      id: current.deal.id,
                      data: {
                        action: action as CommitteeActionAction,
                        note,
                        revision: current.revision,
                        last: events[0]?.id ?? "",
                      },
                    },
                    {
                      onSuccess: () => {
                        setNote("");
                        refreshDeal(qc,current.deal.id);
                      },
                    },
                  );
                }}
              >
                {names[action]}
              </Btn>
            ))}
          </div>
        </>
      )}
      <p role="status">
        {save.isError
          ? "Signature not recorded. Refresh and check your role and revision."
          : save.isSuccess
            ? "Decision recorded."
            : ""}
      </p>
    </div>
  );
}
