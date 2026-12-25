// Mirror build.mjs's Markdown loader when running route tests under tsx.
import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";
registerHooks({
  load(url, context, next) {
    if (url.startsWith("file:") && url.endsWith(".md"))
      return {
        shortCircuit: true,
        format: "module",
        source:
          "export default " +
          JSON.stringify(readFileSync(new URL(url), "utf8")),
      };
    return next(url, context);
  },
});
