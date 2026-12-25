import OpenAI from "openai";
let client: OpenAI | undefined;
export function ai() {
  return (client ??= new OpenAI({
    apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
    baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
    timeout: 45000,
    maxRetries: 0,
  }));
}
export function failure(error: unknown) {
  const name = error instanceof Error ? error.name : "";
  if (
    /Timeout|Abort/.test(name) ||
    (error instanceof Error && /Timeout|Abort/.test(error.constructor.name))
  )
    return "timeout";
  if (error instanceof SyntaxError) return "invalid_json";
  if (name === "ZodError") return "invalid_fields";
  if (error instanceof Error && error.message === "Missing document summary")
    return "missing_summary";
  if (error instanceof Error && error.message === "No supported findings")
    return "unsupported";
  if (error instanceof Error && error.message === "Truncated")
    return "truncated";
  if (error instanceof OpenAI.APIError && error.status === 429)
    return "provider_limit";
  return "upstream";
}
// Prefer complete sections. On very large files preserve all page regions,
// prioritizing financial tables in each. Report exactly how much was omitted.
export function sections(raw: string, limit = 96000) {
  if (raw.length <= limit) return { text: raw, warning: "" };
  const chunks: string[] = [];
  for (let i = 0; i < 12; i++) {
    const block = raw.slice(
      Math.floor((raw.length * i) / 12),
      Math.floor((raw.length * (i + 1)) / 12),
    );
    const width = Math.floor(limit / 12);
    const at = block.search(
      /\b(?:trailing|noi|rent roll|vacancy|expense|asking price|unit\s+rent|operating income)\b|\t\d+[,.]\d+/i,
    );
    const start = Math.min(
      block.length - width,
      Math.max(0, at < 0 ? (i === 11 ? block.length - width : 0) : at - 500),
    );
    chunks.push(block.slice(start, start + width));
  }
  return {
    text: chunks.join("\n[Section boundary; text omitted]\n"),
    warning: `Partial coverage: sampled 12 sections; ${raw.length - chunks.join("").length} characters omitted. Verify missing pages and schedules.`,
  };
}
