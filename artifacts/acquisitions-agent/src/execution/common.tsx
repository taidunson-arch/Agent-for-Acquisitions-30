import type {
  ExecutionFile,
  DealDetail,
  OfferTerms,
} from "@workspace/api-client-react";
import { usd } from "../lib/fmt";
export type Props = {
  file: ExecutionFile;
  deal: DealDetail;
  set: (x: ExecutionFile) => void;
};
export function today() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}
export const documents: Record<string, string> = {
  om: "Offering memorandum",
  rent_roll: "Rent roll",
  t12: "Trailing 12 months",
};
export const money = (x: number) => usd(x, false);
export function Numeric({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <label className="block text-xs min-w-0">
      {label}
      <input
        type="number"
        className="field num mt-1 w-full"
        step="any"
        min={0}
        required
        value={Number.isFinite(value) ? value : ""}
        onChange={(e) => onChange(e.target.valueAsNumber)}
      />
    </label>
  );
}
export function termsIssue(t: OfferTerms) {
  if (
    Object.values(t).some((n) => !Number.isFinite(n) || n < 0 || n > 1e12) ||
    !t.price ||
    t.credit >= t.price
  )
    return "Enter a positive price, a smaller credit and nonnegative amounts.";
  if (
    [t.carryYears, t.assumedYears, t.amortYears].some(
      (n) => !Number.isInteger(n) || n < 1 || n > 50,
    ) ||
    (t.assumed && t.assumedYears > t.amortYears)
  )
    return "Use whole years from 1 to 50. Maturity cannot exceed remaining amortization.";
  if (
    Math.max(t.prefRate, t.carryRate, t.assumedRate) > 100 ||
    t.assumed + t.carry > t.price
  )
    return "Check rates and debt proceeds against price.";
  return "";
}
export function direction({ file, deal }: Pick<Props, "file" | "deal">) {
  const m = deal.report.metrics;
  const t = file.plan.terms;
  const last = [...file.plan.rounds].reverse().find((x) => x.side === "Seller");
  const limit = Math.min(m.ceilingOffer, deal.assumptions.askingPrice);
  const offer = Math.floor(
    Math.min(m.targetOffer, last?.terms.price ?? Infinity, t.price),
  );
  return {
    limit,
    last,
    offer,
    message: !limit
      ? "Walk away · no supported bid"
      : t.price > limit
        ? `Reduce price by ${money(t.price - limit)} or walk away`
        : t.price > m.targetOffer
          ? "Above target · require committee review"
          : "Within target · confirm diligence and terms",
  };
}
export function blockers(file: ExecutionFile, deal: DealDetail) {
  return file.plan.steps.filter(
    (x) =>
      !x.done ||
      !x.due ||
      !x.owner.trim() ||
      !x.title.trim() ||
      (x.dependency && !deal.documents.some((d) => d.docType === x.dependency)),
  );
}
export function brokerText(
  file: ExecutionFile,
  deal: DealDetail,
  kind: string,
) {
  const { limit } = direction({ file, deal });
  const t = file.plan.terms;
  const items = file.checklist
    .filter((x) => x.status !== "cleared")
    .map((x) => x.title);
  const missing = [
    ...new Set(
      blockers(file, deal)
        .filter(
          (x) =>
            x.dependency &&
            !deal.documents.some((d) => d.docType === x.dependency),
        )
        .map((x) => documents[x.dependency]),
    ),
  ];
  const deadlines = blockers(file, deal)
    .filter((x) => x.due)
    .map((x) => `${x.title} — ${x.due}`);
  if (kind === "LOI") {
    if (
      termsIssue(t) ||
      t.price > limit ||
      !Number.isFinite(file.plan.deposit) ||
      file.plan.deposit > t.price ||
      file.plan.deposit < 0
    )
      return "";
    return [
      "DRAFT · NONBINDING LETTER OF INTENT",
      today(),
      `${deal.dealName} · ${deal.address}`,
      "",
      `Proposed purchase price: ${money(t.price)}`,
      `Seller closing credit: ${money(t.credit)}`,
      `Earnest money credited to price: ${file.plan.deposit ? money(file.plan.deposit) : "To be agreed"}`,
      t.assumed
        ? `Subject to assumption of ${money(t.assumed)} at ${t.assumedRate}% for ${t.assumedYears} years, amortized over ${t.amortYears} years, with lender approval.`
        : "Subject to satisfactory acquisition financing.",
      t.carry
        ? `Proposed seller note: ${money(t.carry)} at ${t.carryRate}% interest only; principal due at year ${t.carryYears} or sale, subject to senior lender consent.`
        : "",
      "Proposed milestones (subject to agreement):",
      ...file.plan.steps
        .slice(0, 6)
        .map((x) => `${x.title}: ${x.due || "To be agreed"}`),
      "",
      "Subject to inspection, satisfactory diligence, title, financing, investment committee approval and definitive purchase agreements. This draft does not bind either party. For counsel review only.",
    ].join("\n");
  }
  const request =
    kind === "Terms"
      ? `We would like to discuss a nonbinding purchase price of ${money(t.price)}${t.credit ? `, with a closing credit of ${money(t.credit)}` : ""}.${t.assumed ? ` Please confirm whether the ${money(t.assumed)} loan can be assumed at ${t.assumedRate}% with ${t.assumedYears} years remaining.` : ""}${t.carry ? ` Would the seller consider a ${money(t.carry)} interest-only note at ${t.carryRate}% for ${t.carryYears} years, subject to lender consent?` : ""}\n\nAny proposal remains subject to diligence, financing, investment committee approval and definitive agreements.`
      : kind === "Closing"
        ? `Please confirm the following outstanding dates and let us know of any changes:\n${deadlines.map((x) => "- " + x).join("\n") || "Please send the latest closing calendar."}`
        : `Please help us resolve the following items:\n${[...missing, ...items].map((x) => "- " + x).join("\n") || "Please confirm whether any property information has changed."}`;
  if (kind === "Terms" && (termsIssue(t) || t.price > limit)) return "";
  return `Subject: ${deal.dealName} — ${kind} follow-up\n\nHello${deal.brokerName ? " " + deal.brokerName : ""},\n\n${request}\n\nThank you.`;
}
