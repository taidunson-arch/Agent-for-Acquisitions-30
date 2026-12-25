import { createHash } from "node:crypto";
import { version } from "./committee/workflow";
import { principal } from "./access";

// Cache pure computation, never authorizations or database reads. Every lookup
// follows a fresh read of all its inputs, even on a different server instance.
export function computedCache<T>(capacity: number) {
  const entries = new Map<string, { until: number; value: T }>();
  return {
    clear: () => entries.clear(),
    get(inputs: unknown, compute: () => T) {
      const key = createHash("sha256")
        .update(JSON.stringify([principal().firm, version, inputs]))
        .digest("hex");
      const old = entries.get(key);
      if (old && old.until > Date.now()) return old.value;
      const value = compute();
      if (entries.size >= capacity)
        entries.delete(entries.keys().next().value!);
      entries.set(key, { until: Date.now() + 60000, value });
      return value;
    },
  };
}
