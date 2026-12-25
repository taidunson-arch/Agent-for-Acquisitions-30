import { useState } from "react";
import {
  useGetOperations,
  useRecordReadiness,
  useSetMembership,
  type MemberEditRole,
  type CheckEditStep,
} from "@workspace/api-client-react";
import { useIdentity } from "../access/identity";
import { PageHead } from "../components/shell";
import { Btn } from "../components/ui-kit";
const panel = "panel p-4 space-y-3 text-sm";
const steps: Record<CheckEditStep, [string, string]> = {
  access: [
    "Access and isolation",
    "Confirm a viewer cannot open documents, a revoked member is blocked and a different firm sees none of these deals.",
  ],
  approval: [
    "Committee workflow",
    "Use three verified accounts to submit, review and approve a test deal. Confirm a price change invalidates approval.",
  ],
  finance: [
    "Financial reconciliation",
    "Review Excel controls, portfolio totals, and the independent model comparison. Note remaining differences.",
  ],
  restore: [
    "Recovery rehearsal",
    "Confirm the recovery window and latest usable restore point. Document a non-production recovery exercise, record counts, recalculated totals and elapsed time.",
  ],
  release: [
    "Release review",
    "Verify environment-specific roles, authentication redirects, build, health checks and rollback owner.",
  ],
};
const roles: MemberEditRole[] = [
  "viewer",
  "analyst",
  "reviewer",
  "approver",
  "admin",
];
const format = (s: string) => new Date(s).toLocaleString();
export default function Operations() {
  const { email, firm } = useIdentity();
  const [page, setPage] = useState(0),
    [tab, select] = useState(0);
  const q = useGetOperations({ page }, { query: { staleTime: 10000 } }),
    save = useSetMembership(),
    record = useRecordReadiness();
  const data = q.data;
  if (!data || q.isError)
    return (
      <p>
        {q.isError ? "Unable to load administration." : "Loading permissions…"}{" "}
        <button onClick={() => q.refetch()}>Retry</button>
      </p>
    );
  const actor = (id: string) =>
    data.members.find((x) => x.actor === id)?.email ?? id;
  const active = data.members.filter((x) => x.actor && x.role !== "removed");
  const absent = ["analyst", "reviewer", "approver"].filter(
    (role) => !active.some((m) => m.role === role),
  );
  function change(target: string, role: MemberEditRole) {
    if (
      !confirm(
        `Set ${target} to ${role}? This updates access on the next request and reopens access and approval checks.`,
      )
    )
      return;
    save.mutate(
      { data: { email: target, role } },
      { onSuccess: () => q.refetch() },
    );
  }
  return (
    <>
      <PageHead
        kicker={"Administration · " + firm}
        title="Firm operations"
        subtitle="Manage verified accounts, inspect activity and document release checks."
      >
        <Btn variant="line" disabled={q.isFetching} onClick={() => q.refetch()}>
          Refresh
        </Btn>
      </PageHead>
      <div className="obsidian-band grid grid-cols-2 md:grid-cols-4">
        {[
          ["Active members", active.length],
          ["Deals", data.deals],
          ["Documents", data.documents],
          ["Checks recorded", data.checks.length + " / 5"],
        ].map(([k, v]) => (
          <div className="p-4 border-r border-white/15" key={k}>
            <div className="eyebrow !text-white/75">{k}</div>
            <div className="num text-gold text-xl">{v}</div>
          </div>
        ))}
      </div>
      <div className="flex gap-2 flex-wrap my-4">
        {["Team access", "Activity history", "Readiness & recovery"].map(
          (t, i) => (
            <Btn
              key={t}
              variant={i === tab ? "ink" : "line"}
              onClick={() => select(i)}
            >
              {t}
            </Btn>
          ),
        )}
      </div>
      {tab === 0 ? (
        <section className={panel}>
          <h2 className="font-display text-xl">Authorize an account</h2>
          <p>
            Enter the primary email the member will verify. This does not send
            an email. Share the sign-in link separately. Each account belongs to
            one firm and has one role.
          </p>
          <form
            className="flex gap-3 flex-wrap"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              change(
                String(f.get("email")).trim().toLowerCase(),
                f.get("role") as MemberEditRole,
              );
            }}
          >
            <input
              required
              aria-label="Member email"
              type="email"
              placeholder="Member email"
              className="field flex-1 min-w-0"
              name="email"
            />
            <select aria-label="New role" name="role" className="field !w-auto">
              {roles.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
            <Btn disabled={save.isPending}>Authorize</Btn>
          </form>
          <p role="status">
            {save.isError
              ? "Assignment unavailable. Check the address and your permissions."
              : save.isSuccess
                ? "Access updated."
                : ""}
          </p>
          <p className="text-xs text-muted-foreground">
            Viewers see summaries only. Analysts edit deals and submit reviews.
            Reviewers recommend or return. Approvers decide and close.
            Administrators manage access, documents, deals and policies but
            cannot sign.
          </p>
          {data.members.map((m) => (
            <div
              key={m.email}
              className="flex gap-3 flex-wrap items-center border-t py-3"
            >
              <div className="grow break-all">
                {m.email}
                {email === m.email ? " · You" : ""}
                <div className="text-xs text-muted-foreground">
                  {m.role === "removed"
                    ? "Revoked"
                    : m.actor
                      ? "Active"
                      : "Awaiting verification"}{" "}
                  · {format(m.updatedAt)}
                </div>
              </div>
              <select
                className="field !w-auto"
                aria-label={"Role for " + m.email}
                disabled={email === m.email || save.isPending}
                value={m.role}
                onChange={(e) =>
                  change(m.email, e.target.value as MemberEditRole)
                }
              >
                {[...roles, "removed"].map((r) => (
                  <option key={r} value={r}>
                    {r === "removed" ? "Revoke access" : r}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </section>
      ) : tab === 1 ? (
        <section className={panel}>
          <h2 className="font-display text-xl">Access and changes</h2>
          <p>
            Request history records field names, not document contents. Status 0
            means the outcome was not confirmed.
          </p>
          {data.activity.map((x) => (
            <div className="border-t py-3 space-y-1 break-words" key={x.id}>
              <div className="flex justify-between gap-3">
                <b>{x.action}</b>
                <span className="num">{x.status}</span>
              </div>
              <div>{x.details}</div>
              <div className="text-xs text-muted-foreground">
                {actor(x.actor)} · {x.role} · {format(x.at)}
              </div>
            </div>
          ))}
          <div className="flex gap-2">
            <Btn disabled={!page} onClick={() => setPage(page - 1)}>
              Newer
            </Btn>
            <Btn disabled={!data.more} onClick={() => setPage(page + 1)}>
              Older
            </Btn>
          </div>
        </section>
      ) : (
        <div className="space-y-4">
          <div className={panel}>
            <h2 className="font-display text-xl">Production readiness</h2>
            <p>
              {absent.length
                ? "Missing active roles: " + absent.join(", ")
                : "All three committee roles assigned."}{" "}
              · {data.signed} committee events
            </p>
            <p>
              These are administrator attestations, not automated certification.
              Do not enter secrets or personal financial information.
            </p>
          </div>
          {Object.entries(steps).map(([key, [title, description]]) => {
            const step = key as CheckEditStep,
              c = data.checks.find((x) => x.step === step);
            return (
              <section key={step} className={panel}>
                <div className="eyebrow">{c ? "Recorded" : "Open"}</div>
                <h2 className="font-display text-xl">{title}</h2>
                <p>{description}</p>
                {step === "restore" && (
                  <p>
                    Database → Production → Settings → Advanced: check
                    point-in-time recovery and scheduled backups. Restoring
                    replaces database state; get approval first.{" "}
                    <a
                      className="underline"
                      href="https://docs.replit.com/features/data-and-storage/data-recovery"
                      target="_blank"
                      rel="noreferrer"
                    >
                      Recovery guide ↗
                    </a>
                  </p>
                )}
                {c ? (
                  <>
                    <p>
                      {c.note} · {actor(c.actor)} · {format(c.at)}
                    </p>
                    <Btn
                      disabled={record.isPending}
                      variant="line"
                      onClick={() =>
                        record.mutate(
                          { data: { step, note: "" } },
                          { onSuccess: () => q.refetch() },
                        )
                      }
                    >
                      Reopen
                    </Btn>
                  </>
                ) : (
                  <form
                    className="space-y-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const note = String(
                        new FormData(e.currentTarget).get("note"),
                      ).trim();
                      if (note)
                        record.mutate(
                          { data: { step, note } },
                          { onSuccess: () => q.refetch() },
                        );
                    }}
                  >
                    <textarea
                      name="note"
                      required
                      maxLength={500}
                      className="field w-full"
                      aria-label={title + " evidence"}
                      placeholder="Evidence, date and results"
                    />
                    <Btn disabled={record.isPending}>Record evidence</Btn>
                  </form>
                )}
              </section>
            );
          })}
          {record.isError && <p role="alert">Could not record this check.</p>}
        </div>
      )}
    </>
  );
}
