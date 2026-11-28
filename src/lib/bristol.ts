/** Escala de heces de Bristol (Lewis y Heaton, 1997). 1–2 estreñimiento, 3–4 normal, 5–7 tránsito acelerado o diarrea. */
export const BRISTOL = [
  { n: 1, label: "Pedazos duros separados, como nueces", short: "Bolitas duras" },
  { n: 2, label: "Forma de salchicha, pero grumosa", short: "Grumosa" },
  { n: 3, label: "Salchicha con grietas en la superficie", short: "Con grietas" },
  { n: 4, label: "Salchicha o serpiente, lisa y suave", short: "Lisa y suave" },
  { n: 5, label: "Trozos pastosos con bordes definidos", short: "Trozos blandos" },
  { n: 6, label: "Pedazos blandos y esponjosos, bordes irregulares", short: "Esponjosa" },
  { n: 7, label: "Acuosa, sin pedazos sólidos", short: "Líquida" },
] as const;

export const bristolMeaning = (n: number) => (n <= 2 ? "estreñimiento" : n <= 4 ? "normal" : n === 5 ? "tendencia a tránsito rápido" : "diarrea");
