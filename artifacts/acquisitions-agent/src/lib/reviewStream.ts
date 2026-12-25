import type { AnalystInput, AnalystReview } from "@workspace/api-client-react";
export async function streamReview(
  id: string,
  data: AnalystInput,
  progress: (step: string) => void,
) {
  const res = await fetch(
    `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api/deals/${encodeURIComponent(id)}/review`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/x-ndjson",
      },
      credentials: "include",
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(60000),
    },
  );
  if (!res.ok || !res.body)
    throw Object.assign(
      Error(
        (await res.json().catch(() => null))?.error ?? "Review unavailable.",
      ),
      { status: res.status },
    );
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let rest = "",
    report: AnalystReview | undefined;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const lines = (rest + value).split("\n");
    rest = lines.pop()!;
    for (const line of lines) {
      if (!line) continue;
      const event = JSON.parse(line);
      if (event.error) throw Error(event.error);
      if (event.step) progress(event.step);
      if (event.report) report = event.report;
    }
  }
  if (!report)
    throw Error("Review interrupted. Check saved notes before retrying.");
  return report;
}
