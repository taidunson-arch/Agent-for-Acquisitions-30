import { prospectFromUrl } from "@/lib/market";
import { useRef, useState } from "react";
import { Link, useParams } from "wouter";
import {
  ArrowRight,
  FileSpreadsheet,
  FileText,
  UploadCloud,
  X,
} from "lucide-react";
import {
  extractBrokerFile,
  getGetDealQueryKey,
  useGetDeal,
  type BrokerExtract,
  type DealDetail,
} from "@workspace/api-client-react";
import { PageHead } from "@/components/shell";
import { Btn } from "@/components/ui-kit";
import { readSource, names, type Source, type Kind } from "@/intake/files";
import { Review } from "@/intake/review";

export default function Intake() {
  const { id = "" } = useParams<{ id: string }>();
  const deal = useGetDeal(id, {
    query: { queryKey: getGetDealQueryKey(id), enabled: !!id },
  });
  if (id && !deal.data)
    return (
      <p>
        {deal.isError
          ? "Could not load the saved deal. Return to Pipeline and try again."
          : "Loading deal…"}
      </p>
    );
  return <Workspace key={id} existing={deal.data} />;
}
function Workspace({ existing }: { existing?: DealDetail }) {
  const lead = !existing ? prospectFromUrl() : undefined;
  const input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<Source[]>([]),
    [busy, status] = useState(""),
    [errors, error] = useState<string[]>([]),
    [draft, review] = useState<BrokerExtract[]>(),
    [drag, over] = useState(false);
  const [snapshot, freeze] = useState(existing);
  const active = files.filter((f) => f.kind !== "skip");
  const duplicate = active.some(
    (x, i) => active.findIndex((f) => f.kind === x.kind) !== i,
  );
  const cache = useRef(new WeakMap<Source, BrokerExtract>());
  async function add(list: FileList | null) {
    if (!list?.length || busy) return;
    const next = [...files],
      issues: string[] = [];
    const selected = Array.from(list);
    status(`Reading ${selected.length} files…`);
    for (let i = 0; i < selected.length; i += 3) {
      const results = await Promise.allSettled(
        selected.slice(i, i + 3).map((file) => readSource(file)),
      );
      results.forEach((result, j) => {
        if (result.status === "rejected") {
          issues.push(
            `${selected[i + j].name}: ${result.reason?.message ?? "Unreadable file."}`,
          );
          return;
        }
        for (const f of result.value) {
          if (f.text.length > 1500000) {
            issues.push(
              `${f.fileName}: Export a smaller range (1.5M characters per sheet).`,
            );
            continue;
          }
          if (next.some((x) => x.kind === f.kind)) f.kind = "skip";
          next.push(f);
        }
      });
    }
    setFiles(next);
    error(issues);
    status("");
    if (input.current) input.current.value = "";
  }
  async function analyze() {
    if (!active.length || busy || duplicate) return;
    const docs: BrokerExtract[] = [];
    error([]);
    freeze(existing);
    // A package permits exactly one of each of the three file types.
    let done = 0;
    status(`Extracting 0 of ${active.length}…`);
    const results = await Promise.allSettled(
      active.map(async (f) => {
        try {
          const hit = cache.current.get(f);
          if (hit?.docType === f.kind) return hit;
          const d = await extractBrokerFile(
            { docType: f.kind as Kind, fileName: f.fileName, text: f.text },
            { signal: AbortSignal.timeout(55000) },
          );
          cache.current.set(f, d);
          return d;
        } finally {
          status(`Processed ${++done} of ${active.length} · ${f.fileName}`);
        }
      }),
    );
    const issues: string[] = [];
    results.forEach((result, i) => {
      if (result.status === "fulfilled") docs.push(result.value);
      else
        issues.push(
          `${active[i].fileName}: ${result.reason?.data?.error ?? "Extraction failed. Check the document and retry."}`,
        );
    });
    if (issues.length) {
      error([
        ...issues,
        `${docs.length} of ${active.length} ready. Retry failed files or mark them Skip. Successful results will be reused.`,
      ]);
      status("");
      return;
    }
    review(docs);
    status("");
    window.scrollTo(0, 0);
  }
  return (
    <>
      <PageHead
        title="Broker package"
        kicker={`Acquisitions · ${draft ? "02 / Review" : "01 / Intake"}`}
        subtitle={
          existing
            ? `Update ${existing.dealName}`
            : lead
              ? `Prospect: ${lead.name} · ${lead.address} · HUD ${lead.id}`
              : "Prepare a new deal from the broker’s documents."
        }
      >
        <Link
          href={existing ? `/deals/${existing.id}` : "/pipeline"}
          className="text-xs underline"
        >
          {existing ? "Back to deal" : "Back to pipeline"}
        </Link>
      </PageHead>
      {draft ? (
        <Review
          docs={draft}
          existing={snapshot}
          back={() => review(undefined)}
        />
      ) : (
        <div className="grid xl:grid-cols-[minmax(0,1fr)_330px] gap-5 items-start">
          <section className="panel min-w-0">
            <div className="flex justify-between px-5 py-3 schedule-bar">
              <b className="font-mono uppercase text-xs tracking-wider">
                Source files
              </b>
              <span className="num text-xs">{active.length} selected</span>
            </div>
            <div className="p-5 space-y-4">
              <input
                ref={input}
                className="hidden"
                type="file"
                multiple
                disabled={!!busy}
                accept=".pdf,.csv,.tsv,.xlsx,.txt"
                aria-label="Broker files"
                onChange={(e) => add(e.target.files)}
              />
              <button
                disabled={!!busy}
                className={`w-full border border-dashed border-ink/50 flex flex-col gap-3 items-center justify-center px-4 py-12 hover:bg-gold/10 ${drag ? "bg-gold/20" : "bg-muted/40"}`}
                onClick={() => input.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  over(true);
                }}
                onDragLeave={() => over(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  over(false);
                  add(e.dataTransfer.files);
                }}
              >
                <UploadCloud
                  className="text-signal"
                  size={34}
                  strokeWidth={1.5}
                />
                <span className="font-display text-2xl">
                  Drop files or browse
                </span>
                <span className="text-xs text-muted-foreground">
                  Searchable PDF, XLSX, CSV, TSV or TXT · 30 MB per file
                </span>
              </button>
              {files.map((f, i) => (
                <div
                  key={i}
                  className="flex flex-wrap gap-3 items-center border-b pb-3 border-border text-sm"
                >
                  <span className="min-w-[150px] flex-1 break-all">
                    {f.fileName}
                  </span>
                  <select
                    aria-label={`Type of ${f.fileName}`}
                    disabled={!!busy}
                    className="field !w-auto"
                    value={f.kind}
                    onChange={(e) => {
                      error([]);
                      setFiles(
                        files.map((v, j) =>
                          j === i
                            ? { ...v, kind: e.target.value as Source["kind"] }
                            : v,
                        ),
                      );
                    }}
                  >
                    <option value="skip">Skip this file</option>
                    {Object.entries(names).map(([k, v]) => (
                      <option value={k} key={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                  <button
                    aria-label={`Remove ${f.fileName}`}
                    disabled={!!busy}
                    onClick={() => {
                      setFiles(files.filter((_, j) => i !== j));
                      error([]);
                    }}
                  >
                    <X size={16} />
                  </button>
                </div>
              ))}
              {duplicate && (
                <p className="text-sm text-signal">
                  Choose one source per type. Skip extra files or sheets.
                </p>
              )}
              {errors.map((v, i) => (
                <p
                  role="alert"
                  key={i}
                  className="text-sm text-signal break-words"
                >
                  {v}
                </p>
              ))}
              {busy && (
                <p role="status" className="text-sm break-words">
                  {busy}
                </p>
              )}
              <p className="text-xs leading-relaxed text-muted-foreground">
                Check file types before analysis. Remove tenant names and
                personal details. Selected text may be sent to AI for
                extraction. Only reviewed extracts and deal data are saved, not
                original files.
              </p>
              <Btn
                variant="signal"
                disabled={!!busy || !active.length || duplicate}
                onClick={analyze}
              >
                Prepare underwriting draft <ArrowRight size={15} />
              </Btn>
            </div>
          </section>
          <aside className="space-y-4">
            <section className="panel">
              <div className="bg-ink text-card px-4 py-3 font-mono uppercase text-xs tracking-widest">
                Package coverage
              </div>
              {(Object.keys(names) as Kind[]).map((k, i) => (
                <div key={k} className="p-4 border-b border-border">
                  <div className="flex gap-2 items-center font-semibold text-sm">
                    {i === 0 ? (
                      <FileText size={16} />
                    ) : (
                      <FileSpreadsheet size={16} />
                    )}
                    {names[k]}
                  </div>
                  <div className="eyebrow pt-2">
                    {active.some((f) => f.kind === k)
                      ? "Selected"
                      : existing?.documents.some((d) => d.docType === k)
                        ? "On file"
                        : "Not supplied"}
                  </div>
                </div>
              ))}
              <p className="p-4 text-sm">
                Start with any one document. Missing records and discrepancies
                become prioritized broker requests.
              </p>
            </section>
            <div className="panel p-4 text-sm space-y-3">
              <div className="eyebrow">Spreadsheet templates</div>
              <p>
                Use these headings for unit and expense detail. Start month is
                relative to acquisition.
              </p>
              {[
                [
                  "Rent roll",
                  "Unit,Count,Current Rent,Market Rent,Start Month",
                ],
                ["T-12", "Category,Annual Cost"],
              ].map(([label, header]) => (
                <a
                  key={label}
                  className="block underline"
                  download={`${label}.csv`}
                  href={`data:text/csv;charset=utf-8,${encodeURIComponent(header + "\r\n")}`}
                >
                  {label} CSV template
                </a>
              ))}
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
