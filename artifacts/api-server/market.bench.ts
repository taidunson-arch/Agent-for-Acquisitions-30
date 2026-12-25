// No deal data or model calls. Measures only public HTTP response bodies.
import { marketEvidence, benchmarks } from "./src/lib/markets";
const original = globalThis.fetch;
let calls = 0,
  bytes = 0;
globalThis.fetch = async (...args) => {
  calls++;
  const response = await original(...args);
  const data = await response.arrayBuffer();
  bytes += data.byteLength;
  return new Response(data, {
    status: response.status,
    headers: response.headers,
  });
};
try {
  for (const pass of ["cold", "warm"]) {
    calls = bytes = 0;
    const start = performance.now();
    const evidence = await marketEvidence("Raleigh", "debt");
    console.log({
      pass,
      ms: performance.now() - start,
      calls,
      bytes,
      lines: evidence.length,
    });
  }
  console.log(await benchmarks());
} finally {
  globalThis.fetch = original;
}
