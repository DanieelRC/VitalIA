/** Número escrito por el usuario; lo incompleto («-», «.», «abc») vale 0 para no romper los cálculos. */
export function parseNum(v: string | null | undefined) {
  const s = (v ?? "").trim().replace(",", ".").replace("−", "-");
  const x = Number(s);
  return s === "" || !Number.isFinite(x) ? 0 : x;
}
