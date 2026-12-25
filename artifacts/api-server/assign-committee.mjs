// Owner-only CLI, never an HTTP endpoint. Run independently for each environment.
import { clerkClient } from "@clerk/express";
const [email, role] = process.argv.slice(2);
if (!email || !["analyst", "reviewer", "approver", "remove"].includes(role))
  throw Error(
    "Supply a verified email and analyst | reviewer | approver | remove",
  );
const { data } = await clerkClient.users.getUserList({ emailAddress: [email] });
const user = data.find(
  (u) =>
    u.primaryEmailAddress?.emailAddress.toLowerCase() === email.toLowerCase() &&
    u.primaryEmailAddress?.verification?.status === "verified",
);
if (!user || data.length !== 1)
  throw Error("Exactly one verified primary account required");
if (user.publicMetadata.icRole !== role)
  await clerkClient.users.updateUserMetadata(user.id, {
    publicMetadata: { icRole: role === "remove" ? null : role },
  });
console.log("Committee assignment updated.");
