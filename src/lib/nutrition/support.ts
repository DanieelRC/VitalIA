// Soporte nutricional enteral y parenteral: cálculos puros (sin base de datos) para la orden, el formulario y el agente.
// Es una propuesta de cálculo: la prescripción la valida el equipo tratante.

const r = (x: number, d = 1) => Math.round(x * 10 ** d) / 10 ** d;

export type Alert = { level: "info" | "warn" | "danger"; text: string };

// ───────── Metas
export type Goals = { kcal: number; protein_g: number; fluid_ml: number };

/** Metas sugeridas por kg (ASPEN/ESPEN): energía 25–30 kcal/kg, proteína 1.2–2.0 g/kg, líquidos 30–35 mL/kg. */
export function suggestGoals(weightKg: number, o: { kcalPerKg?: number; proteinPerKg?: number; fluidPerKg?: number } = {}): Goals {
  return { kcal: Math.round(weightKg * (o.kcalPerKg ?? 25)), protein_g: Math.round(weightKg * (o.proteinPerKg ?? 1.3)), fluid_ml: Math.round(weightKg * (o.fluidPerKg ?? 30)) };
}

// ───────── Enteral
export const ENTERAL_TYPES = {
  polimerica_estandar: { label: "Polimérica estándar", group: "Polimérica", kcalPerMl: 1.0, proteinGPerL: 40, osmolality: 300, water: 0.84 },
  polimerica_hiperproteica: { label: "Polimérica hiperproteica", group: "Polimérica", kcalPerMl: 1.25, proteinGPerL: 63, osmolality: 400, water: 0.81 },
  polimerica_hipercalorica: { label: "Polimérica hipercalórica", group: "Polimérica", kcalPerMl: 1.5, proteinGPerL: 60, osmolality: 500, water: 0.78 },
  polimerica_concentrada: { label: "Polimérica concentrada (2 kcal/mL)", group: "Polimérica", kcalPerMl: 2.0, proteinGPerL: 84, osmolality: 700, water: 0.7 },
  oligomerica: { label: "Oligomérica (peptídica)", group: "Oligomérica", kcalPerMl: 1.0, proteinGPerL: 40, osmolality: 350, water: 0.85 },
  oligomerica_hipercalorica: { label: "Oligomérica hipercalórica", group: "Oligomérica", kcalPerMl: 1.5, proteinGPerL: 67, osmolality: 450, water: 0.77 },
  monomerica: { label: "Monomérica (elemental)", group: "Monomérica", kcalPerMl: 1.0, proteinGPerL: 38, osmolality: 550, water: 0.85 },
  renal: { label: "Especializada renal (diálisis)", group: "Especializada", kcalPerMl: 1.8, proteinGPerL: 81, osmolality: 600, water: 0.72 },
  diabetes: { label: "Especializada para diabetes", group: "Especializada", kcalPerMl: 1.0, proteinGPerL: 42, osmolality: 350, water: 0.85 },
  pulmonar: { label: "Especializada pulmonar", group: "Especializada", kcalPerMl: 1.5, proteinGPerL: 62, osmolality: 475, water: 0.79 },
  hepatica: { label: "Especializada hepática", group: "Especializada", kcalPerMl: 1.5, proteinGPerL: 40, osmolality: 690, water: 0.76 },
  inmunomoduladora: { label: "Inmunomoduladora", group: "Especializada", kcalPerMl: 1.3, proteinGPerL: 78, osmolality: 480, water: 0.8 },
} as const;
export type EnteralType = keyof typeof ENTERAL_TYPES;

export const ENTERAL_ACCESS = { sng: "Sonda nasogástrica", sny: "Sonda nasoyeyunal", gastrostomia: "Gastrostomía", yeyunostomia: "Yeyunostomía", oral: "Vía oral (suplemento)" } as const;
export const PARENTERAL_ACCESS = { cvc: "Catéter venoso central", picc: "PICC", periferica: "Vía periférica" } as const;

export type EnteralInput = {
  weightKg: number; goals: Goals; type: EnteralType;
  /** Valores de la fórmula que se usa (si difieren de los típicos) */
  kcalPerMl?: number; proteinGPerL?: number; water?: number; osmolality?: number;
  method: "continua" | "intermitente" | "bolo"; hours?: number; feeds?: number;
  startRate?: number; stepRate?: number; stepHours?: number; access?: keyof typeof ENTERAL_ACCESS;
};

export function enteral(i: EnteralInput) {
  const t = ENTERAL_TYPES[i.type];
  const kcalPerMl = i.kcalPerMl || t.kcalPerMl, proteinGPerL = i.proteinGPerL || t.proteinGPerL, water = i.water || t.water, osm = i.osmolality || t.osmolality;
  const volume = i.goals.kcal / kcalPerMl;
  const protein = (volume / 1000) * proteinGPerL;
  const proteinGap = Math.max(0, i.goals.protein_g - protein);
  const freeWater = volume * water;
  const flushes = Math.max(0, i.goals.fluid_ml - freeWater);
  const alerts: Alert[] = [];
  let rate: number | null = null, perFeed: number | null = null;
  const steps: { hour: number; rate: number }[] = [];

  if (i.method === "continua") {
    const hours = i.hours || 24;
    rate = volume / hours;
    const start = i.startRate || 20, step = i.stepRate || 20, every = i.stepHours || 8;
    for (let h = 0, x = Math.min(start, rate); ; h += every) {
      steps.push({ hour: h, rate: r(x, 0) });
      if (x >= rate - 0.5 || steps.length > 30) break;
      x = Math.min(rate, x + step);
    }
    if (rate > 150) alerts.push({ level: "warn", text: `Velocidad alta (${r(rate, 0)} mL/h): considera una fórmula más concentrada o más horas.` });
  } else {
    const feeds = i.feeds || (i.method === "bolo" ? 6 : 5);
    perFeed = volume / feeds;
    if (i.method === "bolo" && perFeed > 400) alerts.push({ level: "warn", text: `Bolo de ${r(perFeed, 0)} mL: arriba de 400 mL por toma aumenta el riesgo de intolerancia.` });
  }
  if ((i.access === "sny" || i.access === "yeyunostomia") && i.method === "bolo") alerts.push({ level: "danger", text: "En acceso pospilórico (yeyuno) no se dan bolos: usa infusión continua." });
  if ((i.access === "sny" || i.access === "yeyunostomia") && osm > 500) alerts.push({ level: "warn", text: `Osmolalidad ${osm} mOsm/kg en yeyuno: vigila diarrea; considera oligomérica o isosmolar.` });
  if (proteinGap > 5) alerts.push({ level: "info", text: `Faltan ${r(proteinGap, 0)} g de proteína para la meta: agrega módulo proteico o cambia a hiperproteica.` });

  return {
    kcalPerMl, proteinGPerL, osmolality: osm, volume_ml: r(volume, 0), rate_ml_h: rate == null ? null : r(rate, 0), per_feed_ml: perFeed == null ? null : r(perFeed, 0),
    kcal: r(volume * kcalPerMl, 0), protein_g: r(protein, 0), protein_gap_g: r(proteinGap, 0), free_water_ml: r(freeWater, 0), flush_ml: r(flushes, 0),
    kcal_per_kg: r((volume * kcalPerMl) / i.weightKg), protein_per_kg: r(protein / i.weightKg, 2), steps, alerts,
  };
}

// ───────── Parenteral
/** kcal por mL de emulsión lipídica (incluye glicerol y fosfolípidos) según su concentración. */
const LIPID_KCAL_PER_ML: Record<number, number> = { 10: 1.1, 20: 2.0, 30: 3.0 };

export type ParenteralInput = {
  weightKg: number; hours: number; access?: keyof typeof PARENTERAL_ACCESS;
  dextrose: { pct: number; ml: number }; aminoacids: { pct: number; ml: number }; lipids: { pct: number; ml: number };
  /** Otros volúmenes (electrolitos, agua, vitaminas) en mL y electrolitos totales en mEq (Na + K + Ca + Mg) */
  otherMl?: number; electrolytesMeq?: number;
};

export function parenteral(i: ParenteralInput) {
  const dexG = (i.dextrose.pct / 100) * i.dextrose.ml, aaG = (i.aminoacids.pct / 100) * i.aminoacids.ml, lipG = (i.lipids.pct / 100) * i.lipids.ml;
  const dexKcal = dexG * 3.4, aaKcal = aaG * 4, lipKcal = i.lipids.ml * (LIPID_KCAL_PER_ML[i.lipids.pct] ?? (i.lipids.pct / 100) * 10);
  const volume = i.dextrose.ml + i.aminoacids.ml + i.lipids.ml + (i.otherMl ?? 0);
  const total = dexKcal + aaKcal + lipKcal, npc = dexKcal + lipKcal, n = aaG / 6.25;
  const gir = (dexG * 1000) / i.weightKg / (i.hours * 60);
  const osm = (dexG * 5 + aaG * 10 + lipG * 0.71 + (i.electrolytesMeq ?? 0) * 2) / (volume / 1000);
  const alerts: Alert[] = [];
  if (gir > 5) alerts.push({ level: "danger", text: `Velocidad de infusión de glucosa ${r(gir, 1)} mg/kg/min: arriba de 5 hay riesgo de hiperglucemia y esteatosis.` });
  else if (gir > 4) alerts.push({ level: "warn", text: `Velocidad de infusión de glucosa ${r(gir, 1)} mg/kg/min: en paciente crítico se recomienda ≤ 4.` });
  if (i.access === "periferica" && osm > 900) alerts.push({ level: "danger", text: `Osmolaridad ${r(osm, 0)} mOsm/L por vía periférica: el máximo es 900 (riesgo de flebitis). Usa vía central o diluye.` });
  const lipPerKg = lipG / i.weightKg;
  if (lipPerKg > 2.5) alerts.push({ level: "danger", text: `Lípidos ${r(lipPerKg, 2)} g/kg/día: el máximo recomendado es 2.5.` });
  else if (lipPerKg > 1.5) alerts.push({ level: "warn", text: `Lípidos ${r(lipPerKg, 2)} g/kg/día: vigila triglicéridos (> 400 mg/dL suspende o reduce).` });
  const ratio = n ? npc / n : 0;
  if (n && (ratio < 70 || ratio > 200)) alerts.push({ level: "info", text: `Relación kcal no proteicas/g N de ${r(ratio, 0)}:1 (habitual 80–150:1; más baja en estrés alto).` });

  return {
    volume_ml: r(volume, 0), rate_ml_h: r(volume / i.hours, 0),
    dextrose_g: r(dexG, 0), aminoacids_g: r(aaG, 0), lipids_g: r(lipG, 0), nitrogen_g: r(n, 1),
    kcal: r(total, 0), npc_kcal: r(npc, 0), npc_n_ratio: r(ratio, 0), gir: r(gir, 2), osmolarity: r(osm, 0),
    kcal_per_kg: r(total / i.weightKg), protein_per_kg: r(aaG / i.weightKg, 2), lipids_per_kg: r(lipPerKg, 2),
    dist: { cho: r((dexKcal / total) * 100, 0), prot: r((aaKcal / total) * 100, 0), lip: r((lipKcal / total) * 100, 0) },
    alerts,
  };
}

/** Volúmenes de parenteral que cubren las metas: proteína con aminoácidos, y el resto de la energía 70 % dextrosa / 30 % lípidos. */
export function parenteralFromGoals(g: Goals, o: { dexPct?: number; aaPct?: number; lipPct?: number; lipidShare?: number } = {}) {
  const dexPct = o.dexPct ?? 50, aaPct = o.aaPct ?? 10, lipPct = o.lipPct ?? 20, share = o.lipidShare ?? 0.3;
  const aaMl = g.protein_g / (aaPct / 100);
  const npc = Math.max(0, g.kcal - g.protein_g * 4);
  const lipMl = (npc * share) / (LIPID_KCAL_PER_ML[lipPct] ?? 2);
  const dexMl = (npc * (1 - share)) / 3.4 / (dexPct / 100);
  return { dextrose: { pct: dexPct, ml: Math.round(dexMl) }, aminoacids: { pct: aaPct, ml: Math.round(aaMl) }, lipids: { pct: lipPct, ml: Math.round(lipMl) } };
}

// ───────── Seguimiento
export const TOLERANCE = ["Distensión", "Náusea", "Vómito", "Diarrea", "Estreñimiento", "Residuo gástrico alto", "Hiperglucemia", "Hipoglucemia"] as const;

export function dayAdherence(deliveredMl: number, prescribedMl: number) {
  const pct = prescribedMl ? (deliveredMl / prescribedMl) * 100 : 0;
  return { pct: r(pct, 0), tone: pct >= 80 ? "normal" : pct >= 60 ? "limite" : "bajo" } as const;
}
