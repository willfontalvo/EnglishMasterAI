/**
 * Algoritmo de Repetición Espaciada estilo Anki (SM-2 mejorado).
 *
 * Calificaciones soportadas:
 *  - 1 (Muy difícil / Otra vez): Reintenta en esta misma sesión (1 min).
 *  - 3 (Difícil): Si es nueva o repetida hoy, vuelve en 5 min -> 3 min -> 1 min
 *                 (cada vez más cerca según las veces repetidas en el día).
 *                 Si ya es madura, programa un intervalo corto (menor que Bien).
 *  - 4 (Bien): 1 día -> 3 días -> intervalo * efactor.
 *  - 5 (Fácil): 4 días -> 7 días -> intervalo * efactor * 1.3 (siempre más días que Bien).
 */

export function getLocalDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysToLocalDate(days, baseDate = new Date()) {
  const target = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  target.setDate(target.getDate() + days);
  return getLocalDateString(target);
}

export function createInitialSm2() {
  return {
    interval: 0,
    repetition: 0,
    efactor: 2.5,
    nextReviewDate: getLocalDateString(),
  };
}

/**
 * Recalcula los parámetros SM-2 estilo Anki.
 * @param {{ interval: number, repetition: number, efactor: number, nextReviewDate: string }} currentSm2
 * @param {1 | 3 | 4 | 5} quality
 * @param {number} [sessionRepeats=0] Número de veces que la tarjeta ya se repitió hoy en esta sesión
 * @returns {{
 *   sm2: { interval: number, repetition: number, efactor: number, nextReviewDate: string },
 *   requeueInSession: boolean,
 *   label: string,
 *   delayMinutes: number
 * }}
 */
export function calculateAnkiSm2(currentSm2, quality, sessionRepeats = 0) {
  const q = Number(quality);
  if (![1, 3, 4, 5].includes(q)) {
    throw new Error(`Calificación SM-2 inválida: ${quality}`);
  }

  let interval = Number(currentSm2?.interval ?? 0);
  let repetition = Number(currentSm2?.repetition ?? 0);
  let efactor = Number(currentSm2?.efactor ?? 2.5);
  const repeats = Math.max(0, Number(sessionRepeats) || 0);

  let requeueInSession = false;
  let delayMinutes = 0;
  let label = '';

  if (q === 1) {
    // Muy difícil: siempre repite en esta misma sesión (1 min)
    repetition = 0;
    interval = 0;
    efactor = Math.max(1.3, efactor - 0.2);
    requeueInSession = true;
    delayMinutes = 1;
    label = '1 min';
  } else if (q === 3) {
    // Difícil: si es nueva/en aprendizaje o ya se repitió hoy, vuelve cada vez más cerca en esta sesión
    efactor = Math.max(1.3, efactor - 0.14);
    if (repetition === 0 || interval === 0 || repeats > 0) {
      requeueInSession = true;
      // 1ra vez: 5 min, 2da vez: 3 min, 3ra+ vez: 1 min (cada vez más cerca)
      delayMinutes = repeats === 0 ? 5 : repeats === 1 ? 3 : 1;
      interval = 0;
      label = `${delayMinutes} min`;
    } else {
      // Tarjeta madura: intervalo corto (menor que Bien)
      interval = Math.max(1, Math.round(interval * 1.2));
      repetition += 1;
      label = formatDays(interval);
    }
  } else if (q === 4) {
    // Bien
    if (repetition === 0) {
      interval = 1;
    } else if (repetition === 1) {
      interval = 3;
    } else {
      interval = Math.max(interval + 1, Math.round(interval * efactor));
    }
    repetition += 1;
    label = formatDays(interval);
  } else if (q === 5) {
    // Fácil: siempre varios días más que Bien
    efactor = Math.min(3.5, efactor + 0.15);
    if (repetition === 0) {
      interval = 4;
    } else if (repetition === 1) {
      interval = 7;
    } else {
      const goodInterval = Math.max(interval + 1, Math.round(interval * efactor));
      interval = Math.max(goodInterval + 2, Math.round(interval * efactor * 1.3));
    }
    repetition += 1;
    label = formatDays(interval);
  }

  efactor = Math.round(efactor * 100) / 100;

  return {
    sm2: {
      interval,
      repetition,
      efactor,
      nextReviewDate: requeueInSession ? getLocalDateString() : addDaysToLocalDate(interval),
    },
    requeueInSession,
    delayMinutes,
    label,
  };
}

/**
 * Compatibilidad directa para obtener solo el objeto SM-2.
 */
export function calculateSm2(currentSm2, quality, sessionRepeats = 0) {
  return calculateAnkiSm2(currentSm2, quality, sessionRepeats).sm2;
}

/**
 * Devuelve la etiqueta exacta del próximo repaso para cada botón (ej. "1 min", "5 min", "1 día", "4 días").
 */
export function previewSm2Intervals(currentSm2, sessionRepeats = 0) {
  return {
    1: calculateAnkiSm2(currentSm2, 1, sessionRepeats).label,
    3: calculateAnkiSm2(currentSm2, 3, sessionRepeats).label,
    4: calculateAnkiSm2(currentSm2, 4, sessionRepeats).label,
    5: calculateAnkiSm2(currentSm2, 5, sessionRepeats).label,
  };
}

function formatDays(days) {
  return days === 1 ? '1 día' : `${days} días`;
}
