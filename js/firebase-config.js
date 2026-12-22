/**
 * Configuración pública de Firebase (Plan Spark gratuito) y URL del Proxy en Google Apps Script.
 *
 * IMPORTANTE DE SEGURIDAD:
 * - Las claves de Firebase aquí presentes son identificadores públicos del proyecto (la seguridad real
 *   recae en Firebase Authentication y las reglas de `firestore.rules`).
 * - NUNCA coloques aquí tu GEMINI_API_KEY. Esa clave vive exclusivamente en Google Apps Script
 *   (`PropertiesService.getScriptProperties()`).
 */

import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyDmfNdmOr_TXidOvubkrNt6On-jK2TLgoo',
  authDomain: 'englishmasterai-df7ca.firebaseapp.com',
  projectId: 'englishmasterai-df7ca',
  storageBucket: 'englishmasterai-df7ca.firebasestorage.app',
  messagingSenderId: '65450547709',
  appId: '1:65450547709:web:22b561a59c2f4ab1be2194',
};

/**
 * URL pública de tu Web App desplegada en Google Apps Script:
 * Ejemplo: https://script.google.com/macros/s/AKfycb.../exec
 */
export const GAS_PROXY_URL =
  'https://script.google.com/macros/s/AKfycbwJsi9wUVFiybIPKZG0ig3BA9-sYZRe1OSrNeXyZvEiYX5ukmpBoFZZSV3cjiPZyM4M/exec';

/**
 * Verifica si el usuario aún no ha reemplazado los placeholders de Firebase.
 */
export function isFirebaseConfigured() {
  return (
    Boolean(FIREBASE_CONFIG.apiKey) &&
    !FIREBASE_CONFIG.apiKey.startsWith('TU_') &&
    Boolean(FIREBASE_CONFIG.projectId) &&
    !FIREBASE_CONFIG.projectId.startsWith('TU_')
  );
}

/**
 * Verifica si la URL del proxy de Google Apps Script ya fue configurada.
 */
export function isGasConfigured() {
  return (
    Boolean(GAS_PROXY_URL) &&
    GAS_PROXY_URL.startsWith('https://script.google.com/macros/s/') &&
    !GAS_PROXY_URL.includes('TU_DEPLOYMENT_ID')
  );
}

export const app = initializeApp(FIREBASE_CONFIG);
export const auth = getAuth(app);
export const db = getFirestore(app);
