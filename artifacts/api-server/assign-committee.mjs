// Trusted shell: node artifacts/api-server/assign-committee.mjs <email> <role> [firm]
import { provision } from "../../lib/db/provision.mjs";
const [email, role, firm = "primary"] = process.argv.slice(2);
if (!role)
  throw Error("Specify admin, analyst, reviewer, approver, viewer or remove");
await provision(firm, email, role === "remove" ? "removed" : role);
console.log("Assignment saved. Activation requires a verified primary email.");
