export const CIRC = ["cintura", "cadera", "brazo", "brazo_contraido", "muslo_superior", "muslo", "pantorrilla", "cuello", "muneca"];
export const FOLDS = ["triceps", "biceps", "subescapular", "suprailiaco", "supraespinal", "abdominal", "muslo", "pecho", "axilar", "pantorrilla"];
export const DIAM = ["humero", "codo", "femur", "muneca"];
export const BIA = ["grasa_pct", "musculo_kg", "agua_pct", "visceral"];

/** Los diámetros óseos van en cm; un valor mayor de 30 solo puede estar en mm (p. ej. húmero 64 mm → 6.4 cm). */
export const diametersCm = (d: Record<string, number>) =>
  Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v > 30 ? Math.round(v * 10) / 100 : v]));
