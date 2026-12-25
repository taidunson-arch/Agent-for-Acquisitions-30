import { test } from "node:test";
import assert from "node:assert/strict";
import { scope, permits, owned, principal, roles } from "./access";
test("no write can inherit another request or select a firm from input", async () => {
  assert.throws(() => owned({ id: "x" }));
  await Promise.all(
    ["one", "two"].map((firm) =>
      scope.run({ firm, actor: firm, role: "viewer", email: "" }, async () => {
        await new Promise((resolve) => setImmediate(resolve));
        assert.equal(principal().firm, firm);
        assert.equal(owned([{ id: "a", firm: "other" }])[0].firm, firm);
      }),
    ),
  );
  assert.throws(() => principal());
});
test("summary viewers cannot read deal files, document extracts, execution, or exports", () => {
  for (const path of ["/deals", "/portfolio/summary"])
    assert.equal(permits("viewer", "GET", path), true);
  for (const path of [
    "/learning",
    "/committee/a",
    "/deals/a/export/excel",
    "/deals/a",
    "/deals/a/execution",
    "/deals/a/documents",
    "/deals/a/export/ic-memo",
  ])
    assert.equal(permits("viewer", "GET", path), false);
});
test("administration, underwriting, and signatures are distinct capabilities", () => {
  for (const role of roles) {
    assert.equal(permits(role, "DELETE", "/deals/a"), role === "admin");
    assert.equal(permits(role, "POST", "/learning/policies"), role === "admin");
    assert.equal(
      permits(role, "POST", "/deals/a/documents/parse"),
      ["admin", "analyst"].includes(role),
    );
    assert.equal(
      permits(role, "POST", "/committee/a"),
      ["analyst", "reviewer", "approver"].includes(role),
    );
    assert.equal(
      permits(role, "PATCH", "/deals/a", { stage: "closed" }),
      role === "approver",
    );
  }
});
