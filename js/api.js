/**
 * Cliente HTTP hacia el Proxy Seguro en Google Apps Script (`Code.gs`).
 *
 * NOTA TÉCNICA SOBRE CORS EN GOOGLE APPS SCRIPT:
 * Se envía `Content-Type: text/plain;charset=utf-8` (petición CORS simple) para evitar
 * preflights `OPTIONS` que los servidores de Google Apps Script no responden.
 * El cuerpo sigue siendo JSON válido y `Code.gs` lo parsea con `JSON.parse(e.postData.contents)`.
 */

import { GAS_PROXY_URL, isGasConfigured } from './firebase-config.js';

/**
 * Solicita nuevas palabras personalizadas al proxy de Apps Script + Gemini.
 * @param {{ userEmail: string, profile: object, excludeWords: string[] }} payload
 * @returns {Promise<Array<object>>}
 */
export async function requestDailyVocabulary({ userEmail, profile, excludeWords }) {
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
    body: JSON.stringify({
      userEmail,
      profile,
      excludeWords,
    }),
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
    throw new Error(data.error || 'Error desconocido al generar vocabulario.');
  }

  if (!Array.isArray(data.words)) {
    throw new Error('El proxy no devolvió una lista válida de palabras.');
  }

  return data.words;
}
