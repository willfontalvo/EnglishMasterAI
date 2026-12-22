/**
 * Cliente HTTP hacia el Proxy Seguro en Google Apps Script (`Code.gs`).
 *
 * NOTA TÉCNICA SOBRE CORS EN GOOGLE APPS SCRIPT:
 * Se envía `Content-Type: text/plain;charset=utf-8` (petición CORS simple) para evitar
 * preflights `OPTIONS` que los servidores de Google Apps Script no responden.
 */

import { GAS_PROXY_URL, isGasConfigured } from './firebase-config.js';

async function postToProxy(bodyObj) {
  if (!isGasConfigured()) {
    throw new Error(
      'Falta configurar GAS_PROXY_URL en js/firebase-config.js con la URL de tu despliegue de Google Apps Script.'
    );
  }

  const response = await fetch(GAS_PROXY_URL, {
    method: 'POST',
    redirect: 'follow',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify(bodyObj),
  });

  if (!response.ok) {
    throw new Error(`El servidor proxy respondió con error HTTP ${response.status}.`);
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error('La respuesta del proxy no es un JSON válido. Revisa el despliegue de Code.gs.');
  }

  if (!data.ok) {
    throw new Error(data.error || 'Error desconocido en el servidor proxy.');
  }

  return data;
}

/**
 * Solicita a Gemini un tema del día y 3 preguntas cotidianas en español.
 * @param {{ userEmail: string, profile: object, customTopic?: string }} payload
 * @returns {Promise<{ topic: string, questions: string[] }>}
 */
export async function requestDailyQuestions({ userEmail, profile, customTopic = '' }) {
  const data = await postToProxy({
    action: 'get_daily_questions',
    userEmail,
    profile,
    customTopic,
  });

  return {
    topic: data.topic || 'Tu día en inglés',
    questions: Array.isArray(data.questions) ? data.questions : [],
  };
}

/**
 * Solicita palabras clave + sesión de oraciones cotidianas personalizadas a Gemini.
 * @param {{ userEmail: string, profile: object, excludeWords: string[], dailyContext?: object | null, sentenceCount?: number }} payload
 * @returns {Promise<{ words: Array<object>, sentences: Array<object> }>}
 */
export async function requestDailyVocabulary({
  userEmail,
  profile,
  excludeWords,
  dailyContext = null,
  sentenceCount = 4,
}) {
  const data = await postToProxy({
    action: 'generate_vocabulary',
    userEmail,
    profile,
    excludeWords,
    dailyContext,
    sentenceCount,
  });

  return {
    words: Array.isArray(data.words) ? data.words : [],
    sentences: Array.isArray(data.sentences) ? data.sentences : [],
  };
}
