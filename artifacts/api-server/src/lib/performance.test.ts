import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { aiReservations as leases, db } from "@workspace/db";
import { reserve } from "./limits";
import { scope } from "./access";
import { cited } from "./analyst";
import { readTable } from "./brokerIntake";
import { sections, failure } from "./ai";
import { benchmarks, marketEvidence } from "./markets";
import { rentUrl } from "./marketSources";
import { calibration } from "./calibration";

test("debt fetches just two national sources; outage backoff, dated benchmarks and cross-city sharing", async (t) => {
  const urls: string[] = [];
  const fetchMock = t.mock.method(
    globalThis,
    "fetch",
    async (url: string, init: RequestInit) => {
      urls.push(url);
      assert.ok(init.signal);
      const id = new URL(url).searchParams.get("id");
      if (id === "SOFR") throw new DOMException("timeout", "TimeoutError");
      if (url === rentUrl)
        return new Response(
          'RegionID,SizeRank,RegionName,RegionType,StateName,2020-02-29\n1,2,"Raleigh, NC",msa,NC,1000',
        );
      if (!id) return Response.json({ features: [] });
      return new Response(`observation_date,${id}\n2020-01-01,4.78`);
    },
  );
  try {
    assert.deepEqual(await marketEvidence("Raleigh", "sources"), []);
    const lines = await marketEvidence("Raleigh", "debt");
    assert.equal(urls.length, 2);
    assert.match(lines.join(" "), /STALE/);
    assert.match(lines.join(" "), /SOFR unavailable/);
    const now = Date.now();
    t.mock.method(Date, "now", () => now + 61000);
    await marketEvidence("Tampa", "debt");
    const rates = await benchmarks();
    assert.equal(urls.length, 2);
    assert.equal(rates[1].value, "Unavailable");
    assert.match(rates[0].delta, /FRED .*2020-01-01/);
    await Promise.all(
      ["Raleigh", "Columbus", "Tampa", "Nashville"].flatMap((c) => [
        marketEvidence(c, "market"),
        marketEvidence(c, "committee"),
      ]),
    );
    await calibration("raleigh");
    assert.equal(urls.filter((s) => s === rentUrl).length, 1);
    assert.equal(urls.filter((s) => s.includes("DGS10")).length, 1);
    assert.ok(!urls.some((s) => /hud.gov|xlsx/i.test(s)));
  } finally {
    fetchMock.mock.restore();
  }
});
test("damaged citations and truncated responses keep only complete supported findings", () => {
  const valid = {
    title: "Claim",
    assessment: "Confirm rent.",
    action: "Get leases.",
    evidence: ["E1", "BAD", "E1"],
  };
  const payload = JSON.stringify({
    findings: [
      valid,
      { ...valid, evidence: ["BAD"] },
      { ...valid, assessment: null },
    ],
  });
  for (const raw of [payload, payload.slice(0, -15)]) {
    const out = cited(raw, { E1: "Saved lease" }, "test");
    assert.equal(out.findings.length, 1);
    assert.deepEqual(out.findings[0].evidence, ["Saved lease"]);
    assert.ok(out.warning);
  }
  assert.throws(() => cited(payload, {}, "test"), /No supported/);
  assert.throws(() => cited("invalid", {}, "test"), SyntaxError);
  assert.equal(failure(new DOMException("", "TimeoutError")), "timeout");
});
test("middle tables survive long files; partial coverage is explicit", () => {
  const raw =
    "notes\n".repeat(18000) +
    "\nUnit\tRent\nA\t1250\n" +
    "notes\n".repeat(18000);
  assert.equal(
    readTable({ docType: "rent_roll", text: raw, fileName: "test" })?.leases[0]
      .rent,
    1250,
  );
  const sample = sections(raw);
  assert.match(sample.text, /A\t1250/);
  assert.match(sample.warning, /omitted/);
  const short = raw.slice(50000, 130000);
  assert.deepEqual(sections(short), { text: short, warning: "" });
});
test("database leases bound concurrent callers by user, firm and job and recover from expiry", async () => {
  const firms = [randomUUID(), randomUUID()];
  const run = (firm: string, actor: string, job?: string) =>
    scope.run({ actor, firm, email: "", role: "analyst" }, () =>
      reserve(job ? "review" : "intake", job),
    );
  try {
    const group = await Promise.all(
      Array.from({ length: 7 }, () => run(firms[0], "a")),
    );
    assert.equal(group.filter(Boolean).length, 3);
    for (let i = 0; i < 3; i++) assert.ok(await run(firms[0], "b"));
    assert.equal(await run(firms[0], "c"), null);
    assert.ok(await run(firms[1], "a"));
    await db
      .update(leases)
      .set({ expires: new Date(0) })
      .where(eq(leases.firm, firms[0]));
    assert.ok(await run(firms[0], "c"));
    const jobs = await Promise.all(
      ["a", "b"].map((actor) => run(firms[0], actor, "same")),
    );
    assert.equal(jobs.filter(Boolean).length, 1);
    assert.ok(await run(firms[1], "a", "same"));
  } finally {
    await db.delete(leases).where(inArray(leases.firm, firms));
  }
});
