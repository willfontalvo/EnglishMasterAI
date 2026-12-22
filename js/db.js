/**
 * Capa de acceso a Cloud Firestore (Plan Spark).
 *
 * Rutas utilizadas:
 * - users/{uid}/profile/settings
 * - users/{uid}/vocabulary/{wordId}  (wordId = palabra normalizada en minúsculas)
 */

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import { db } from './firebase-config.js?v=10';
import { createInitialSm2, getLocalDateString } from './sm2.js?v=10';

export const DEFAULT_PROFILE = {
  name: '',
  englishLevel: 'A1',
  professions: [],
  dailyRoutine: '',
  dailyGoal: {
    irregularVerbs: 2,
    regularVerbs: 1,
    nouns: 2,
  },
};

const VALID_TYPES = new Set(['irregular_verb', 'regular_verb', 'noun', 'expression']);

/**
 * Normaliza una palabra para usarla como `wordId` en minúsculas en Firestore.
 * Impide duplicados por mayúsculas/espacios y evita caracteres inválidos en IDs de documento.
 * @param {string} word
 * @returns {string}
 */
export function toWordId(word) {
  return String(word || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_-]/g, '');
}

/**
 * Obtiene el perfil del usuario desde `users/{uid}/profile/settings`.
 * @param {string} uid
 * @returns {Promise<object | null>}
 */
export async function getUserProfile(uid) {
  const ref = doc(db, 'users', uid, 'profile', 'settings');
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    return null;
  }
  const data = snap.data();
  return {
    ...DEFAULT_PROFILE,
    ...data,
    dailyGoal: {
      ...DEFAULT_PROFILE.dailyGoal,
      ...(data.dailyGoal || {}),
    },
    professions: Array.isArray(data.professions) ? data.professions : [],
  };
}

/**
 * Guarda o actualiza el perfil del usuario en `users/{uid}/profile/settings`.
 * @param {string} uid
 * @param {object} profile
 */
export async function saveUserProfile(uid, profile) {
  const ref = doc(db, 'users', uid, 'profile', 'settings');

  const sanitized = {
    name: String(profile.name || '').trim().slice(0, 100),
    englishLevel: ['A1', 'A2', 'B1'].includes(profile.englishLevel) ? profile.englishLevel : 'A1',
    professions: Array.isArray(profile.professions)
      ? profile.professions
          .map((item) => String(item).trim().slice(0, 100))
          .filter(Boolean)
          .slice(0, 10)
      : [],
    dailyRoutine: String(profile.dailyRoutine || '').trim().slice(0, 1000),
    dailyGoal: {
      irregularVerbs: clampInt(profile.dailyGoal?.irregularVerbs, 0, 10, 2),
      regularVerbs: clampInt(profile.dailyGoal?.regularVerbs, 0, 10, 1),
      nouns: clampInt(profile.dailyGoal?.nouns, 0, 10, 2),
    },
    updatedAt: serverTimestamp(),
  };

  await setDoc(ref, sanitized, { merge: false });
  return sanitized;
}

/**
 * Obtiene todo el vocabulario guardado del usuario, ordenado del más reciente al más antiguo.
 * @param {string} uid
 * @returns {Promise<Array<object>>}
 */
export async function getAllVocabulary(uid) {
  const colRef = collection(db, 'users', uid, 'vocabulary');
  const q = query(colRef, orderBy('createdAt', 'desc'));
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => ({
    id: d.id,
    ...d.data(),
  }));
}

/**
 * Extrae el array `excludeWords` con todas las palabras ya guardadas por el usuario.
 * @param {string} uid
 * @returns {Promise<string[]>}
 */
export async function getExcludeWords(uid) {
  const colRef = collection(db, 'users', uid, 'vocabulary');
  const snapshot = await getDocs(colRef);
  const wordsSet = new Set();

  snapshot.docs.forEach((docSnap) => {
    const data = docSnap.data();
    if (data?.word) {
      wordsSet.add(String(data.word).trim().toLowerCase());
    }
    wordsSet.add(docSnap.id.toLowerCase());
  });

  return Array.from(wordsSet);
}

/**
 * Verifica contra Firestore cada palabra recibida de la IA (por `wordId` en minúsculas)
 * y guarda únicamente las que no existen previamente.
 * @param {string} uid
 * @param {Array<object>} rawWords
 * @returns {Promise<{ saved: Array<object>, skippedCount: number }>}
 */
export async function saveGeneratedWords(uid, rawWords) {
  const saved = [];
  let skippedCount = 0;
  const seenInBatch = new Set();

  for (const item of rawWords) {
    const cleanWord = String(item?.word || '').trim();
    const wordId = toWordId(cleanWord);

    if (!cleanWord || !wordId || seenInBatch.has(wordId)) {
      skippedCount += 1;
      continue;
    }
    seenInBatch.add(wordId);

    const docRef = doc(db, 'users', uid, 'vocabulary', wordId);

    // Doble verificación obligatoria contra Firestore antes de guardar
    const existing = await getDoc(docRef);
    if (existing.exists()) {
      skippedCount += 1;
      continue;
    }

    const type = VALID_TYPES.has(item.type) ? item.type : 'noun';
    const isVerb = type === 'irregular_verb' || type === 'regular_verb';

    const baseForm = String(item.forms?.base || cleanWord).trim().slice(0, 100);
    const pastForm = String(item.forms?.past || '').trim().slice(0, 100);
    const participleForm = String(item.forms?.participle || '').trim().slice(0, 100);

    const forms =
      isVerb && baseForm && pastForm && participleForm
        ? {
            base: baseForm,
            past: pastForm,
            participle: participleForm,
          }
        : null;

    const initialSm2 = createInitialSm2();

    const te = item.tenseExamples;
    let exampleContext = String(item.exampleContext || '').trim();
    let exampleTranslation = String(item.exampleTranslation || '').trim();

    if (
      isVerb &&
      te &&
      typeof te === 'object' &&
      te.baseEn &&
      te.pastEn &&
      te.participleEn
    ) {
      exampleContext = [
        String(te.baseEn).trim().slice(0, 155),
        String(te.pastEn).trim().slice(0, 155),
        String(te.participleEn).trim().slice(0, 155),
      ].join(' || ');

      exampleTranslation = [
        String(te.baseEs || '').trim().slice(0, 155),
        String(te.pastEs || '').trim().slice(0, 155),
        String(te.participleEs || '').trim().slice(0, 155),
      ].join(' || ');
    }

    const record = {
      word: cleanWord.slice(0, 100),
      type,
      forms,
      translation: String(item.translation || '').trim().slice(0, 200) || 'Sin traducción',
      phonetic: String(item.phonetic || '').trim().slice(0, 100),
      exampleContext: exampleContext.slice(0, 500) || cleanWord,
      exampleTranslation: exampleTranslation.slice(0, 500) || 'Sin traducción',
      sm2: initialSm2,
      createdAt: serverTimestamp(),
    };

    await setDoc(docRef, record);
    saved.push({
      id: wordId,
      ...record,
      createdAt: new Date(),
    });
  }

  return { saved, skippedCount };
}

/**
 * Guarda las oraciones cotidianas generadas en la sesión diaria como documentos
 * `type: "expression"` en `users/{uid}/vocabulary/{wordId}` para que también
 * entren en el algoritmo SM-2 y nunca se repitan.
 * @param {string} uid
 * @param {Array<object>} rawSentences
 * @returns {Promise<{ saved: Array<object>, skippedCount: number }>}
 */
export async function saveGeneratedSentences(uid, rawSentences) {
  const mapped = (Array.isArray(rawSentences) ? rawSentences : [])
    .map((item) => {
      const english = String(item?.english || '').trim().slice(0, 100);
      if (!english) return null;
      const situation = String(item?.situation || '').trim();
      const rawExEs = String(item?.exampleTranslation || '').trim();
      const exampleTranslation = situation
        ? `[${situation}] ${rawExEs}`.slice(0, 500)
        : rawExEs.slice(0, 500);

      return {
        word: english,
        type: 'expression',
        forms: null,
        translation: String(item?.spanish || '').trim().slice(0, 200) || 'Sin traducción',
        phonetic: String(item?.phonetic || '').trim().slice(0, 100),
        exampleContext: String(item?.exampleContext || english).trim().slice(0, 500),
        exampleTranslation: exampleTranslation || 'Sin traducción',
      };
    })
    .filter(Boolean);

  return saveGeneratedWords(uid, mapped);
}

/**
 * Obtiene las tarjetas pendientes de repaso hoy (`sm2.nextReviewDate <= hoy`).
 * @param {string} uid
 * @returns {Promise<Array<object>>}
 */
export async function getDueVocabulary(uid) {
  const today = getLocalDateString();
  const colRef = collection(db, 'users', uid, 'vocabulary');
  const q = query(colRef, where('sm2.nextReviewDate', '<=', today));
  const snapshot = await getDocs(q);

  return snapshot.docs
    .map((d) => ({
      id: d.id,
      ...d.data(),
    }))
    .sort((a, b) => (a.sm2?.nextReviewDate || '').localeCompare(b.sm2?.nextReviewDate || ''));
}

/**
 * Actualiza únicamente el objeto `sm2` de una palabra tras calificarla en el repaso.
 * @param {string} uid
 * @param {string} wordId
 * @param {{ interval: number, repetition: number, efactor: number, nextReviewDate: string }} nextSm2
 */
export async function updateWordSm2(uid, wordId, nextSm2) {
  const docRef = doc(db, 'users', uid, 'vocabulary', wordId);
  await updateDoc(docRef, {
    sm2: nextSm2,
  });
}

/**
 * Elimina una palabra del vocabulario del usuario.
 * @param {string} uid
 * @param {string} wordId
 */
export async function deleteVocabularyWord(uid, wordId) {
  const docRef = doc(db, 'users', uid, 'vocabulary', wordId);
  await deleteDoc(docRef);
}

/**
 * Decodifica los ejemplos en Presente (base), Pasado (past) y Participio (participle)
 * guardados en `exampleContext` / `exampleTranslation` con separador ` || `.
 */
export function parseTenseExamples(item) {
  const enParts = String(item?.exampleContext || '')
    .split(' || ')
    .map((s) => s.trim())
    .filter(Boolean);
  const esParts = String(item?.exampleTranslation || '')
    .split(' || ')
    .map((s) => s.trim())
    .filter(Boolean);

  const baseEn = enParts[0] || item?.word || '';
  const baseEs = esParts[0] || item?.translation || '';

  const pastEn =
    enParts[1] ||
    (item?.forms?.past ? `Yesterday, I ${item.forms.past} ...` : baseEn);
  const pastEs =
    esParts[1] ||
    (enParts[1] ? baseEs : `Pasado de "${item?.word || ''}" (${item?.forms?.past || ''}). Genera una nueva lección para ejemplos en 3 tiempos.`);

  const participleEn =
    enParts[2] ||
    (item?.forms?.participle ? `I have ${item.forms.participle} ...` : baseEn);
  const participleEs =
    esParts[2] ||
    (enParts[2] ? baseEs : `Participio de "${item?.word || ''}" (${item?.forms?.participle || ''}).`);

  return {
    base: { en: baseEn, es: baseEs },
    past: { en: pastEn, es: pastEs },
    participle: { en: participleEn, es: participleEs },
    hasAllTenses: enParts.length >= 3,
  };
}

/**
 * Lee un documento de estado sincronizado entre celular y PC en `users/{uid}/appData/{docId}`.
 * @param {string} uid
 * @param {'readings' | 'media' | 'preferences' | 'lessonMeta' | 'extraLessons'} docId
 * @returns {Promise<{ items?: Array<any>, data?: object } | null>}
 */
export async function getUserAppData(uid, docId) {
  try {
    const ref = doc(db, 'users', uid, 'appData', docId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    return snap.data();
  } catch (err) {
    console.warn(`No se pudo leer appData/${docId}:`, err?.message || err);
    return null;
  }
}

/**
 * Guarda estado sincronizado entre celular y PC en `users/{uid}/appData/{docId}`.
 * @param {string} uid
 * @param {'readings' | 'media' | 'preferences' | 'lessonMeta' | 'extraLessons'} docId
 * @param {{ items?: Array<any>, data?: object }} payload
 */
export async function saveUserAppData(uid, docId, payload) {
  try {
    const ref = doc(db, 'users', uid, 'appData', docId);
    const record = { updatedAt: serverTimestamp() };
    if (Array.isArray(payload.items)) {
      record.items = payload.items.slice(0, 100);
    }
    if (payload.data && typeof payload.data === 'object') {
      record.data = payload.data;
    }
    await setDoc(ref, record, { merge: false });
  } catch (err) {
    console.warn(`No se pudo guardar appData/${docId}:`, err?.message || err);
  }
}

function clampInt(value, min, max, fallback) {
  const n = Number.parseInt(value, 10);
  if (Number.isNaN(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}
