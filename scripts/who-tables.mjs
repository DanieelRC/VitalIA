// Convierte las tablas LMS oficiales de la OMS (repositorios WorldHealthOrganization/anthro y anthroplus) a un JSON
// compacto por mes de edad (0–19 años) para src/lib/nutrition/who/tables.json.
// Uso: node scripts/who-tables.mjs <carpeta con los .txt descargados>
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2];
if (!dir) throw new Error("Indica la carpeta de las tablas descargadas.");
const read = (f) => readFileSync(join(dir, `${f}.txt`), "utf8").trim().split(/\r?\n/).slice(1).map((l) => l.split("\t"));
const r4 = (x) => Math.round(Number(x) * 1e5) / 1e5;
const SEX = { 1: "M", 2: "F" };

/** 0–60 meses desde las tablas diarias (edad en días = mes × 30.4375) y 61+ meses desde las de 2007. */
function byAge(daily, monthly, maxMonth) {
  const out = { M: [], F: [] };
  const d = read(daily);
  for (const sx of ["1", "2"]) {
    const rows = new Map(d.filter((r) => r[0] === sx).map((r) => [Number(r[1]), r]));
    for (let m = 0; m <= 60; m++) {
      const r = rows.get(Math.round(m * 30.4375));
      if (r) out[SEX[sx]].push([m, r4(r[2]), r4(r[3]), r4(r[4])]);
    }
    if (monthly) for (const r of read(monthly).filter((x) => x[0] === sx && Number(x[1]) > 60 && Number(x[1]) <= maxMonth)) out[SEX[sx]].push([Number(r[1]), r4(r[2]), r4(r[3]), r4(r[4])]);
  }
  return out;
}

/** Peso para longitud/talla cada 0.5 cm. */
function byLength(file) {
  const out = { M: [], F: [] };
  for (const r of read(file)) {
    const cm = Number(r[1]);
    if (Math.abs(cm * 2 - Math.round(cm * 2)) < 1e-6) out[SEX[r[0]]].push([cm, r4(r[2]), r4(r[3]), r4(r[4])]);
  }
  return out;
}

const tables = {
  source: "OMS: Patrones de crecimiento infantil 2006 (0–5 años) y Referencia de crecimiento 2007 (5–19 años). github.com/WorldHealthOrganization/anthro y anthroplus",
  peso_edad: byAge("weianthro", "wfawho2007", 120),
  talla_edad: byAge("lenanthro", "hfawho2007", 228),
  imc_edad: byAge("bmianthro", "bfawho2007", 228),
  pc_edad: byAge("hcanthro", null, 60),
  peso_longitud: byLength("wflanthro"),
  peso_talla: byLength("wfhanthro"),
};
writeFileSync(new URL("../src/lib/nutrition/who/tables.json", import.meta.url), JSON.stringify(tables));
console.log(Object.entries(tables).filter(([k]) => k !== "source").map(([k, v]) => `${k}: ${v.M.length}/${v.F.length}`).join(" · "));
