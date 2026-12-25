export const cities = {
  raleigh: "Raleigh, NC",
  nashville: "Nashville, TN",
  columbus: "Columbus, OH",
  tampa: "Tampa, FL",
};
export function marketKey(name: string) {
  return Object.keys(cities).find((k) =>
    new RegExp(
      `^${k}(?:[ -][^,]+)?,?\\s*${cities[k as keyof typeof cities].slice(-2)}$|^${k}$`,
      "i",
    ).test(name.trim()),
  );
}
export function prospectFromUrl() {
  const p = new URLSearchParams(location.search);
  const id = p.get("hud"),
    name = p.get("name"),
    address = p.get("address"),
    market = p.get("market");
  if (
    !id ||
    !/^\d+$/.test(id) ||
    !name ||
    !address ||
    !market ||
    !Object.values(cities).includes(market)
  )
    return;
  return {
    id,
    name: name.slice(0, 180),
    address: address.slice(0, 220),
    market,
  };
}
