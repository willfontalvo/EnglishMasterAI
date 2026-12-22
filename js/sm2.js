/**
 * Algoritmo de Repetición Espaciada SuperMemo-2 (SM-2)
 * Calificaciones soportadas:
 *  - 1: Otra vez (olvido total)
 *  - 3: Difícil (recordado con esfuerzo)
 *  - 4: Bien (recordado correctamente)
 *  - 5: Fácil (recordado sin esfuerzo)
 */

/**
 * Devuelve la fecha local actual en formato YYYY-MM-DD (evita desfases de zona horaria UTC).
 * @param {Date} [date=new Date()]
 * @returns {string}
 */
export function getLocalDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Suma `days` días a una fecha local y retorna YYYY-MM-DD.
 * @param {number} days
 * @param {Date} [baseDate=new Date()]
 * @returns {string}
 */
export function addDaysToLocalDate(days, baseDate = new Date()) {
  const target = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  target.setDate(target.getDate() + days);
  return getLocalDateString(target);
}

/**
 * Estado SM-2 inicial para una palabra recién generada.
 * Queda lista para repasar hoy mismo (`nextReviewDate = hoy`).
 */
export function createInitialSm2() {
  return {
    interval: 0,
    repetition: 0,
    efactor: 2.5,
    nextReviewDate: getLocalDateString(),
  };
}

/**
 * Recalcula los parámetros SM-2 según la calificación del usuario.
 * @param {{ interval: number, repetition: number, efactor: number, nextReviewDate: string }} currentSm2
 * @param {1 | 3 | 4 | 5} quality
 * @returns {{ interval: number, repetition: number, efactor: number, nextReviewDate: string }}
 */
export function calculateSm2(currentSm2, quality) {
  const q = Number(quality);
  if (![1, 3, 4, 5].includes(q)) {
    throw new Error(`Calificación SM-2 inválida: ${quality}`);
  }

  let interval = Number(currentSm2?.interval ?? 0);
  let repetition = Number(currentSm2?.repetition ?? 0);
  let efactor = Number(currentSm2?.efactor ?? 2.5);

  if (q < 3) {
    repetition = 0;
    interval = 1;
  } else {
    if (repetition === 0) {
      interval = 1;
    } else if (repetition === 1) {
      interval = 6;
    } else {
      interval = Math.round(interval * efactor);
    }
    repetition += 1;
  }

  // Ajuste de facilidad (E-Factor) según fórmula SM-2
  efactor = efactor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
  if (efactor < 1.3) {
    efactor = 1.3;
  }
  efactor = Math.round(efactor * 100) / 100;

  return {
    interval,
    repetition,
    efactor,
    nextReviewDate: addDaysToLocalDate(interval),
  };
}

/**
 * Devuelve una vista previa del intervalo en días para cada botón de calificación.
 * @param {{ interval: number, repetition: number, efactor: number, nextReviewDate: string }} currentSm2
 * @returns {{ 1: string, 3: string, 4: string, 5: string }}
 */
export function previewSm2Intervals(currentSm2) {
  const formatDays = (days) => (days === 1 ? '1 día' : `${days} días`);
  return {
    1: formatDays(calculateSm2(currentSm2, 1).interval),
    3: formatDays(calculateSm2(currentSm2, 3).interval),
    4: formatDays(calculateSm2(currentSm2, 4).interval),
    5: formatDays(calculateSm2(currentSm2, 5).interval),
  };
}
