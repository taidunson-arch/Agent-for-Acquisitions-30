import { createContext, useContext } from "react";
import type { AccessInfo } from "@workspace/api-client-react";
export const Identity = createContext<AccessInfo | null>(null);
export function useIdentity() {
  const value = useContext(Identity);
  if (!value) throw Error("Sign in required");
  return value;
}
export function visible(role: string, path: string) {
  const section = path.split("/")[1];
  if (!section || section === "pipeline") return true;
  if (role === "viewer") return false;
  if (role === "admin") return true;
  if (["operations", "buy-boxes"].includes(section)) return false;
  return (
    role === "analyst" ||
    ["committee", "risk", "compare", "markets", "strategy"].includes(section)
  );
}
export function usePrivateKey(name: string) {
  const { actor, firm } = useIdentity();
  return `${firm}:${actor}:${name}`;
}
