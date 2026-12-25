import Excel from "exceljs";
import { parentPort, workerData } from "node:worker_threads";
async function parse({ bytes, date, markets, hud }) {
  const file = new Excel.Workbook();
  await file.xlsx.load(bytes);
  const sheet = file.worksheets[0];
  if (
    sheet.getCell("A1").text.trim() !== "property_name_text" ||
    sheet.getCell("D1").text.trim() !== "city_name_text" ||
    sheet.getCell("G1").text.trim() !== "property_id"
  )
    throw Error("Unexpected HUD columns");
  const properties = new Map();
  const seen = new Set();
  sheet.eachRow((row, i) => {
    const cell = (j) => row.getCell(j).text.trim();
    const city = cell(4).toLowerCase();
    if (
      i === 1 ||
      !Object.hasOwn(markets, city) ||
      markets[city].state !== cell(5) ||
      cell(12) !== "Y" ||
      cell(13) !== "Y"
    )
      return;
    const id = cell(7),
      program = cell(11),
      name = cell(1);
    if (
      !id ||
      seen.has(id) ||
      !name ||
      !cell(2) ||
      /232|nursing|care|living|hospital|rehab center/i.test(
        program + " " + name,
      )
    )
      return;
    seen.add(id);
    const list = properties.get(city) ?? [];
    list.push({
      id,
      name,
      address: `${cell(2)}, ${markets[city].name}, ${cell(5)} ${cell(6)}`,
      program,
      url: hud,
    });
    properties.set(city, list);
  });

  return {
    properties,
    date: date
      ? new Date(date).toISOString().slice(0, 10)
      : (file.modified?.toISOString().slice(0, 10) ?? ""),
  };
}
parentPort.postMessage(await parse(workerData));
