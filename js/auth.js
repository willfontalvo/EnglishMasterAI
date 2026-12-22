/**
 * Módulo de Autenticación con Firebase Auth (Email y Contraseña).
 */

import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import { auth } from './firebase-config.js?v=10';

/**
 * Escucha los cambios de sesión del usuario.
 * @param {(user: import('firebase/auth').User | null) => void} callback
 */
export function subscribeAuth(callback) {
  return onAuthStateChanged(auth, callback);
}

/**
 * Inicia sesión con correo y contraseña.
 * @param {string} email
 * @param {string} password
 */
export async function loginUser(email, password) {
  try {
    const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
    return credential.user;
  } catch (error) {
    throw new Error(mapAuthError(error));
  }
}

/**
 * Registra una nueva cuenta con correo y contraseña.
 * @param {string} email
 * @param {string} password
 */
export async function registerUser(email, password) {
  try {
    const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
    return credential.user;
  } catch (error) {
    throw new Error(mapAuthError(error));
  }
}

/**
 * Cierra la sesión actual.
 */
export async function logoutUser() {
  await signOut(auth);
}

/**
 * Traduce códigos de error de Firebase Auth a mensajes claros en español.
 * @param {any} error
 * @returns {string}
 */
function mapAuthError(error) {
  const code = error?.code || '';
  const messages = {
    'auth/invalid-email': 'El correo electrónico no tiene un formato válido.',
    'auth/user-disabled': 'Esta cuenta ha sido deshabilitada.',
    'auth/user-not-found': 'No existe una cuenta registrada con ese correo.',
    'auth/wrong-password': 'La contraseña ingresada es incorrecta.',
    'auth/invalid-credential': 'Correo o contraseña incorrectos.',
    'auth/email-already-in-use': 'Este correo ya está registrado. Intenta iniciar sesión.',
    'auth/weak-password': 'La contraseña debe tener al menos 6 caracteres.',
    'auth/too-many-requests': 'Demasiados intentos fallidos. Espera unos minutos e intenta de nuevo.',
    'auth/network-request-failed': 'Sin conexión a internet. Verifica tu red e intenta de nuevo.',
    'auth/api-key-not-valid.-please-pass-a-valid-api-key.':
      'La API Key de Firebase no es válida. Configura js/firebase-config.js.',
  };

  return messages[code] || `Error de autenticación: ${error?.message || 'desconocido'}`;
}
