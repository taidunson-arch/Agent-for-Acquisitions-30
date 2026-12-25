// Frozen underwriting assumption, not a market observation. Changes require model versioning.
export const agencyRate = 6.35;
export const agency = {
  label: "Agency model assumption",
  value: `${agencyRate.toFixed(2)}%`,
  delta: "ACQ policy · 2026-12-24 · not a quote",
};
