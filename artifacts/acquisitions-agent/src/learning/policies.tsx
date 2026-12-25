import { useState } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  getListBuyBoxesQueryKey, getGetLearningQueryKey,
  useListBuyBoxes,
  usePublishPolicyVersion,
  type BuyBox,
  type LearningReport,
} from "@workspace/api-client-react";
import { Btn } from "../components/ui-kit";
import { date, guidance, panel, type ReviewProps } from "./model";
import { mult, pct } from "../lib/fmt";
function Proposal({ box, data }: { box: BuyBox; data: LearningReport }) {
  const qc = useQueryClient();
  const publish = usePublishPolicyVersion();
  const advice = guidance(data.deals, box.id, box.minDscr);
  const [dscr, set] = useState(String(box.minDscr));
  return (
    <form
      className={panel}
      onSubmit={(e) => {
        e.preventDefault();
        const el = e.currentTarget;
        const f = new FormData(el);
        if (
          !confirm(
            "Create a locked buy-box copy? Existing deal assignments and defaults will not change.",
          )
        )
          return;
        publish.mutate(
          {
            data: {
              parentId: box.id,
              updatedAt: box.updatedAt,
              reason: String(f.get("reason")).trim(),
              tag: String(f.get("tag")).trim(),
              irr: Number(f.get("irr")),
              ltc: Number(f.get("ltc")),
              dscr: +dscr,
            },
          },
          {
            onSuccess: () => {
              el.reset();
              set(String(box.minDscr));
              qc.invalidateQueries({queryKey:getListBuyBoxesQueryKey()});
              qc.invalidateQueries({queryKey:getGetLearningQueryKey()});
            },
          },
        );
      }}
    >
      <h2 className="font-display text-xl">Policy review · {box.versionTag}</h2>
      <p>{advice.note}</p>
      <p className="text-xs text-muted-foreground">
        Based on locked annual results for deals currently assigned to this box.
        A suggested cushion requires at least three properties, a weighted NOI
        miss of more than 5% and shortfalls in a majority of property-years.
      </p>
      {advice.dscr !== box.minDscr && (
        <Btn
          type="button"
          variant="line"
          onClick={() => set(String(advice.dscr))}
        >
          Preview suggested floor
        </Btn>
      )}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <label>
          New version tag
          <input name="tag" maxLength={50} required className="field w-full" />
        </label>
        <label>
          IRR floor % · {box.minLeveredIrrPct}
          <input
            type="number"
            step="any"
            min={0}
            max={60}
            name="irr"
            defaultValue={box.minLeveredIrrPct}
            required
            className="field w-full"
          />
        </label>
        <label>
          DSCR floor · {box.minDscr}×
          <input
            type="number"
            step="any"
            min={1}
            max={5}
            value={dscr}
            onChange={(e) => set(e.target.value)}
            required
            className="field w-full"
          />
        </label>
        <label>
          LTC cap % · {box.maxLtcPct}
          <input
            type="number"
            step="any"
            min={0}
            max={99}
            name="ltc"
            defaultValue={box.maxLtcPct}
            required
            className="field w-full"
          />
        </label>
      </div>
      <label className="block">
        Reason for change
        <textarea
          name="reason"
          maxLength={1500}
          required
          className="field w-full"
        />
      </label>
      <p>
        All other thresholds are copied. The new version is not the default.
        Assign it explicitly from a deal’s buy-box menu.
      </p>
      <Btn disabled={publish.isPending}>Create locked version</Btn>
      <p role="status">
        {publish.isSuccess
          ? `Created ${publish.data.versionTag}. No deals changed.`
          : publish.isError
            ? (publish.error as any)?.data?.error || "Could not save."
            : ""}
      </p>
    </form>
  );
}
export function Policies({ data, deal }: ReviewProps) {
  const q = useListBuyBoxes();
  const [id, pick] = useState(deal.boxId);
  const box = q.data?.find((b) => b.id === id) ?? q.data?.[0];
  return (
    <>
      {box ? (
        <>
          <label className="block text-sm">
            Source policy
            <select
              className="field w-full mt-1"
              value={box.id}
              onChange={(e) => pick(e.target.value)}
            >
              {q.data?.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} · {b.versionTag}
                </option>
              ))}
            </select>
          </label>
          <Proposal box={box} key={box.id} data={data} />
        </>
      ) : (
        <p>{q.isLoading ? "Loading policies…" : "No policies available."}</p>
      )}
      <section className={panel}>
        <h2 className="font-display text-xl">Version history</h2>
        {!data.policies.length && (
          <p>
            No Learning revisions yet.{" "}
            <Link className="underline" href="/buy-boxes">
              View current buy boxes
            </Link>
          </p>
        )}
        {data.policies.map((x) => (
          <div key={x.id} className="border-t border-border pt-2">
            <b>
              {x.parent.versionTag} → {x.tag}
            </b>{" "}
            · {date(x.at)}
            <p>
              IRR {pct(x.parent.minLeveredIrrPct, 2)} → {pct(x.irr, 2)} · DSCR{" "}
              {mult(x.parent.minDscr)} → {mult(x.dscr)} · LTC{" "}
              {pct(x.parent.maxLtcPct)} → {pct(x.ltc)}
            </p>
            <p className="break-words">{x.reason}</p>
          </div>
        ))}
      </section>
    </>
  );
}
