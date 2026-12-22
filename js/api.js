/**
 * Cliente HTTP hacia el Proxy Seguro en Google Apps Script (`Code.gs`).
 */

import { GAS_PROXY_URL, isGasConfigured } from './firebase-config.js?v=10';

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
 * 1. Solicita la lección diaria: palabras clave (con ejemplos en 3 tiempos) + 5 oraciones cotidianas.
 */
export async function requestDailyVocabulary({
  userEmail,
  profile,
  excludeWords,
  sentenceCount = 5,
}) {
  const data = await postToProxy({
    action: 'generate_vocabulary',
    userEmail,
    profile,
    excludeWords,
    sentenceCount,
  });

  return {
    lessonTitle: data.lessonTitle || 'Lección diaria personalizada',
    words: Array.isArray(data.words) ? data.words : [],
    sentences: Array.isArray(data.sentences) ? data.sentences : [],
    grammarTips: Array.isArray(data.grammarTips) ? data.grammarTips : [],
    mediaRecommendations: data.mediaRecommendations || null,
  };
}

/**
 * 2. Ejecuta un turno del Roleplay (4 participaciones IA + 4 participaciones usuario).
 */
export async function requestRoleplayTurn({
  userEmail,
  profile,
  lessonWords,
  history,
  userTurnNumber,
}) {
  const data = await postToProxy({
    action: 'roleplay_turn',
    userEmail,
    profile,
    lessonWords,
    history,
    userTurnNumber,
  });

  return data.roleplay;
}

/**
 * 3. Genera un examen interactivo de 5 preguntas basado en la lección.
 */
export async function requestLessonExam({ userEmail, profile, lessonItems }) {
  const data = await postToProxy({
    action: 'generate_exam',
    userEmail,
    profile,
    lessonItems,
  });

  return data.exam;
}

/**
 * 4. Consulta "¿Cómo se dice...?" para obtener la forma más natural en inglés.
 */
export async function requestHowToSay({ userEmail, profile, queryEs }) {
  const data = await postToProxy({
    action: 'how_to_say',
    userEmail,
    profile,
    queryEs,
  });

  return data.answer;
}

/**
 * 5. Solicita una nueva recomendación de canción y/o serie/película/podcast.
 */
export async function requestMediaRecommendations({
  userEmail,
  profile,
  lessonWords = [],
  excludeTitles = [],
  favoriteGenres = [],
  mode = 'both',
}) {
  const data = await postToProxy({
    action: 'recommend_media',
    userEmail,
    profile,
    lessonWords,
    excludeTitles,
    favoriteGenres,
    mode,
  });

  return data.mediaRecommendations;
}

/**
 * 6. Solicita un tema de monólogo escrito en inglés.
 */
export async function requestMonologuePrompt({ userEmail, profile, lessonWords = [] }) {
  const data = await postToProxy({
    action: 'generate_monologue_prompt',
    userEmail,
    profile,
    lessonWords,
  });

  return data.monologuePrompt;
}

/**
 * 7. Envía el monólogo escrito del usuario para calificación de gramática.
 */
export async function requestGradeMonologue({ userEmail, profile, topic, userTextEn }) {
  const data = await postToProxy({
    action: 'grade_monologue',
    userEmail,
    profile,
    topic,
    userTextEn,
  });

  return data.evaluation;
}

/**
 * 8. Genera una pequeña lectura (fragmento de historia) según géneros favoritos y nivel.
 */
export async function requestReadingStory({
  userEmail,
  profile,
  favoriteGenres = [],
  lessonWords = [],
}) {
  const data = await postToProxy({
    action: 'generate_reading',
    userEmail,
    profile,
    favoriteGenres,
    lessonWords,
  });

  return data.reading;
}

/**
 * 9. Consulta rápida de diccionario para una palabra en inglés no cacheada localmente.
 */
export async function requestLookupWord({ userEmail, word }) {
  const data = await postToProxy({
    action: 'lookup_word',
    userEmail,
    word,
  });

  return data.entry;
}
