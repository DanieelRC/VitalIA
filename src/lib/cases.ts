// Biblioteca de casos clínicos ficticios para practicar (estudiantes y nutriólogos). Todos los datos son inventados.
// Cada caso trae su historia, mediciones, laboratorios y una consigna de lo que hay que resolver.

type M = { daysAgo: number; weight_kg: number; height_cm: number; circumferences?: Record<string, number>; skinfolds?: Record<string, number>; diameters?: Record<string, number>; lengths?: Record<string, number>; bia?: Record<string, number> };
export type CaseTemplate = {
  key: string; title: string; level: "básico" | "intermedio" | "avanzado"; specialty: string; summary: string; task: string;
  patient: { full_name: string; birth_date: string; sex: "M" | "F"; occupation?: string; goal: string; pathologies: string[]; allergies?: string[]; medications?: string; family_history?: string; personal_history?: string; lifestyle?: Record<string, string>; diet_history?: string; eval_profile?: string };
  measurements: M[]; labs?: Record<string, number>; subjective: string; objective: string;
};

export const CASES: CaseTemplate[] = [
  {
    key: "futbolista", title: "Futbolista en pretemporada", level: "intermedio", specialty: "Deportiva",
    summary: "Delantero de 22 años que quiere bajar grasa sin perder potencia antes de la temporada.",
    task: "Calcula somatotipo, Σ6 pliegues y % de grasa (Yuhasz); estima su gasto con la carga de entrenamiento y diseña la distribución de hidratos por día de entrenamiento y de partido. Evalúa su hidratación con la prueba de sudoración.",
    patient: { full_name: "Caso · Diego (futbolista)", birth_date: "2004-03-10", sex: "M", occupation: "Futbolista semiprofesional", goal: "Bajar grasa y mantener potencia", pathologies: [], eval_profile: "deportiva", lifestyle: { actividad: "Entrena 2 h/día, 6 días; partido el domingo", sueno: "7 h", agua: "2 L" }, diet_history: "Desayuna poco antes de entrenar; cena abundante; bebidas deportivas en exceso." },
    measurements: [{ daysAgo: 3, weight_kg: 76.4, height_cm: 178, circumferences: { cabeza: 57, brazo: 31.5, brazo_contraido: 34.2, antebrazo: 27.8, torax: 98, cintura: 79, cadera: 96, muslo_superior: 58, muslo: 55, pantorrilla: 38.5 }, skinfolds: { triceps: 8, subescapular: 9.5, biceps: 4, suprailiaco: 12, supraespinal: 7, abdominal: 13, muslo: 10, pantorrilla: 6 }, diameters: { biacromial: 40.5, torax_transverso: 29.5, torax_ap: 19.5, biiliocrestal: 28.5, humero: 7.1, muneca: 5.8, femur: 9.9 }, lengths: { talla_sentado: 92 } }],
    subjective: "Refiere cansancio en el segundo tiempo y calambres en partidos con calor. Peso antes del entrenamiento 76.4 kg, después 74.9 kg en 1.5 h; bebió 0.5 L.",
    objective: "Ver antropometría ISAK completa.",
  },
  {
    key: "dm2", title: "Diabetes tipo 2 con obesidad", level: "básico", specialty: "Clínica",
    summary: "Mujer de 52 años con DM2 de reciente diagnóstico, HbA1c 8.1 % y obesidad grado I.",
    task: "Calcula IMC, ICC e ICE; estima su requerimiento (GET IOM) con déficit para pérdida de 5–7 %; reparte hidratos por tiempo de comida y propón un plan por equivalentes.",
    patient: { full_name: "Caso · Rosa (DM2)", birth_date: "1974-08-22", sex: "F", occupation: "Comerciante", goal: "Controlar la glucosa y bajar de peso", pathologies: ["Diabetes tipo 2"], medications: "Metformina 850 mg cada 12 h", family_history: "Padre con DM2 y amputación", lifestyle: { actividad: "Sedentaria", sueno: "6 h", peso_habitual: "80" }, diet_history: "Refresco en la comida, tortillas de harina, cena pan dulce con café." },
    measurements: [{ daysAgo: 2, weight_kg: 82.5, height_cm: 158, circumferences: { cintura: 101, cadera: 112, brazo: 33, muneca: 16 }, skinfolds: { triceps: 30, biceps: 18, subescapular: 32, suprailiaco: 31 } }],
    labs: { glucosa: 168, hba1c: 8.1, colesterol: 226, trigliceridos: 245, hdl: 38, ldl: 139, creatinina: 0.8, albumina: 4.1 },
    subjective: "Sed y orina frecuente. Come fuera de casa 4 días por semana.", objective: "TA 135/85.",
  },
  {
    key: "erc", title: "Enfermedad renal crónica G3b", level: "intermedio", specialty: "Clínica",
    summary: "Hombre de 63 años con ERC, hipertensión y potasio limítrofe.",
    task: "Calcula la TFG (CKD-EPI) y su etapa; define proteína, sodio, potasio y fósforo; ajusta el plan y explica los cambios al paciente.",
    patient: { full_name: "Caso · Ernesto (ERC)", birth_date: "1963-01-15", sex: "M", occupation: "Jubilado", goal: "Retrasar la progresión de la enfermedad renal", pathologies: ["Enfermedad renal crónica", "Hipertensión"], medications: "Losartán 50 mg, furosemida 20 mg", lifestyle: { actividad: "Camina 15 min", peso_habitual: "74" } },
    measurements: [{ daysAgo: 5, weight_kg: 71.8, height_cm: 168, circumferences: { cintura: 95, cadera: 98, brazo: 28, pantorrilla: 33 }, skinfolds: { triceps: 12, subescapular: 16 } }],
    labs: { creatinina: 2.1, urea: 78, albumina: 3.7, glucosa: 98, hemoglobina: 11.2 },
    subjective: "Edema leve en tobillos al final del día. Come mucho plátano y jugo de naranja.", objective: "TA 145/90. Edema +. Potasio 5.4 mEq/L, fósforo 4.9 mg/dL.",
  },
  {
    key: "uci", title: "Paciente crítico con nutrición enteral", level: "avanzado", specialty: "Soporte",
    summary: "Hombre de 58 años en UCI tras politraumatismo, con ventilación mecánica y sonda nasogástrica.",
    task: "Tamiza con NRS-2002; calcula energía (Ireton-Jones y 25 kcal/kg) y proteína; prescribe enteral (fórmula, velocidad, progresión y agua libre) y evalúa el riesgo de realimentación. Registra 3 días de seguimiento con tolerancia.",
    patient: { full_name: "Caso · Jorge (UCI)", birth_date: "1968-11-02", sex: "M", goal: "Soporte nutricional en paciente crítico", pathologies: ["Politraumatismo", "Ventilación mecánica"], eval_profile: "clinica", lifestyle: { peso_habitual: "82" } },
    measurements: [{ daysAgo: 1, weight_kg: 79, height_cm: 175, circumferences: { brazo: 29, pantorrilla: 34 }, lengths: { altura_rodilla: 54 } }],
    labs: { glucosa: 182, albumina: 2.8, creatinina: 1.0 },
    subjective: "Ayuno de 4 días por cirugías. Sin antecedentes de alcoholismo.", objective: "Ventilación mecánica, SNG colocada, estable hemodinámicamente. K 3.3 mEq/L, P 2.2 mg/dL, Mg 1.6 mg/dL, PCR 145 mg/L.",
  },
  {
    key: "pediatria", title: "Escolar con sobrepeso", level: "básico", specialty: "Pediatría",
    summary: "Niña de 10 años con sobrepeso, muchas bebidas azucaradas y poca actividad.",
    task: "Evalúa composición corporal (Slaughter) y su estado de nutrición; propone metas familiares sin restricción severa y un plan por equivalentes adecuado a su edad.",
    patient: { full_name: "Caso · Valeria (10 años)", birth_date: "2016-05-30", sex: "F", occupation: "Estudiante de primaria", goal: "Hábitos saludables en familia", pathologies: [], eval_profile: "pediatria_materno", lifestyle: { actividad: "Pantallas 4 h/día", sueno: "8 h" }, diet_history: "Jugo en el lunch, papitas en el recreo, cena quesadillas." },
    measurements: [{ daysAgo: 4, weight_kg: 44, height_cm: 140, circumferences: { cabeza: 53, brazo: 25, cintura: 72, cadera: 82 }, skinfolds: { triceps: 22, subescapular: 18, pantorrilla: 21 } }],
    subjective: "La mamá también quiere bajar de peso. No le gustan las verduras cocidas.", objective: "Acantosis leve en cuello.",
  },
  {
    key: "embarazo", title: "Embarazo de 20 semanas", level: "intermedio", specialty: "Materno",
    summary: "Mujer de 29 años, segundo trimestre, con sobrepeso pregestacional.",
    task: "Calcula la ganancia de peso esperada (IOM 2009) y compárala con la actual; agrega la energía del trimestre y revisa hierro, ácido fólico y calcio en su plan.",
    patient: { full_name: "Caso · Mariana (embarazo)", birth_date: "1997-02-14", sex: "F", occupation: "Maestra", goal: "Embarazo saludable", pathologies: ["Embarazo"], eval_profile: "pediatria_materno", lifestyle: { peso_habitual: "68" }, diet_history: "Náusea matutina ya resuelta; antojo de dulces." },
    measurements: [{ daysAgo: 2, weight_kg: 74.5, height_cm: 162, circumferences: { brazo: 29.5 } }],
    labs: { hemoglobina: 10.9, glucosa: 88, ferritina: 14 },
    subjective: "Peso antes del embarazo 68 kg. Semana 20.", objective: "TA 110/70.",
  },
];

export const caseByKey = (k: string) => CASES.find((c) => c.key === k);
