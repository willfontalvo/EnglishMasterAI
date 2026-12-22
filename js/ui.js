/**
 * Controlador principal de la Interfaz de Usuario (Mobile-First).
 * Orquesta Autenticación, Perfil, Generación diaria con IA, Repaso SM-2,
 * Biblioteca de vocabulario y Pronunciación con Web Speech API (en-US).
 */

import { isFirebaseConfigured, isGasConfigured } from './firebase-config.js';
import { loginUser, logoutUser, registerUser, subscribeAuth } from './auth.js';
import {
  DEFAULT_PROFILE,
  deleteVocabularyWord,
  getAllVocabulary,
  getDueVocabulary,
  getExcludeWords,
  getUserProfile,
  saveGeneratedSentences,
  saveGeneratedWords,
  saveUserProfile,
  updateWordSm2,
} from './db.js';
import { requestDailyQuestions, requestDailyVocabulary } from './api.js';
import { calculateSm2, previewSm2Intervals } from './sm2.js';

const TYPE_META = {
  irregular_verb: {
    label: 'Verbo irregular',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  regular_verb: {
    label: 'Verbo regular',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  noun: {
    label: 'Sustantivo',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  expression: {
    label: 'Oración / Expresión',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
};

const state = {
  user: null,
  profile: null,
  allWords: [],
  dueWords: [],
  todayGenerated: [],
  todaySentences: [],
  studyMode: 'anki',
  studyIndex: 0,
  studyCompleted: false,
  dailyTopic: '',
  dailyQuestions: [],
  preferredVoiceName: localStorage.getItem('vocab_voice_name') || '',
  preferredVoiceRate: Number(localStorage.getItem('vocab_voice_rate')) || 0.82,
  activeTab: 'today',
  authMode: 'login',
  reviewIndex: 0,
  reviewRevealed: false,
  librarySearch: '',
  libraryFilter: 'all',
  isGenerating: false,
  isAskingQuestions: false,
};

// --- Referencias del DOM ---
const el = {
  configWarning: document.getElementById('config-warning'),
  authView: document.getElementById('auth-view'),
  appShell: document.getElementById('app-shell'),
  authTitle: document.getElementById('auth-title'),
  authSubtitle: document.getElementById('auth-subtitle'),
  authForm: document.getElementById('auth-form'),
  authEmail: document.getElementById('auth-email'),
  authPassword: document.getElementById('auth-password'),
  authSubmitBtn: document.getElementById('auth-submit-btn'),
  authToggleBtn: document.getElementById('auth-toggle-btn'),
  authError: document.getElementById('auth-error'),

  headerUserName: document.getElementById('header-user-name'),
  headerUserLevel: document.getElementById('header-user-level'),
  sidebarAvatar: document.getElementById('sidebar-avatar'),
  greetingTitle: document.getElementById('greeting-title'),
  greetingLevelPill: document.getElementById('greeting-level-pill'),
  progressRingArc: document.getElementById('progress-ring-arc'),
  progressRingPct: document.getElementById('progress-ring-pct'),
  progressRingCaption: document.getElementById('progress-ring-caption'),
  themeToggleBtn: document.getElementById('theme-toggle-btn'),
  themeToggleLabel: document.getElementById('theme-toggle-label'),
  themeToggleIcon: document.getElementById('theme-toggle-icon'),
  logoutBtn: document.getElementById('logout-btn'),
  mobileLogoutBtn: document.getElementById('mobile-logout-btn'),

  navButtons: document.querySelectorAll('[data-tab-target]'),
  dueNavBadges: document.querySelectorAll('[data-due-badge]'),
  tabPanels: {
    today: document.getElementById('tab-today'),
    review: document.getElementById('tab-review'),
    library: document.getElementById('tab-library'),
    profile: document.getElementById('tab-profile'),
  },

  statTotal: document.getElementById('stat-total'),
  statDue: document.getElementById('stat-due'),
  statMastered: document.getElementById('stat-mastered'),
  dailyGoalSummary: document.getElementById('daily-goal-summary'),
  profileIncompleteBanner: document.getElementById('profile-incomplete-banner'),
  goProfileFromBannerBtn: document.getElementById('go-profile-from-banner'),
  customTopicInput: document.getElementById('custom-topic-input'),
  askQuestionsBtn: document.getElementById('ask-questions-btn'),
  generateBtn: document.getElementById('generate-btn'),
  dailyQaPanel: document.getElementById('daily-qa-panel'),
  dailyTopicBadge: document.getElementById('daily-topic-badge'),
  refreshQuestionsBtn: document.getElementById('refresh-questions-btn'),
  dailyQuestionsList: document.getElementById('daily-questions-list'),
  generateFromQaBtn: document.getElementById('generate-from-qa-btn'),
  generateStatus: document.getElementById('generate-status'),
  todayStudyBar: document.getElementById('today-study-bar'),
  todayStudyProgress: document.getElementById('today-study-progress'),
  toggleStudyModeBtn: document.getElementById('toggle-study-mode-btn'),
  todayAnkiContainer: document.getElementById('today-anki-container'),
  todayListWrapper: document.getElementById('today-list-wrapper'),
  todaySentencesSection: document.getElementById('today-sentences-section'),
  todaySentencesContainer: document.getElementById('today-sentences-container'),
  todayWordsHeading: document.getElementById('today-words-heading'),
  todayCardsContainer: document.getElementById('today-cards-container'),

  reviewContainer: document.getElementById('review-container'),

  librarySearchInput: document.getElementById('library-search'),
  libraryFilterSelect: document.getElementById('library-filter'),
  libraryList: document.getElementById('library-list'),

  profileForm: document.getElementById('profile-form'),
  profileName: document.getElementById('profile-name'),
  profileLevel: document.getElementById('profile-level'),
  profileProfessions: document.getElementById('profile-professions'),
  profileRoutine: document.getElementById('profile-routine'),
  goalIrregular: document.getElementById('goal-irregular'),
  goalRegular: document.getElementById('goal-regular'),
  goalNouns: document.getElementById('goal-nouns'),
  loadPresetBtn: document.getElementById('load-preset-btn'),
  saveProfileBtn: document.getElementById('save-profile-btn'),
  voiceSelect: document.getElementById('voice-select'),
  voiceRate: document.getElementById('voice-rate'),
  testVoiceBtn: document.getElementById('test-voice-btn'),

  toastContainer: document.getElementById('toast-container'),
};

// --- Inicialización ---
function init() {
  initSidebarTheme();
  renderConfigBanner();
  initSpeechVoices();
  bindEvents();

  if (!isFirebaseConfigured()) {
    el.authView.classList.remove('hidden');
    return;
  }

  subscribeAuth(async (user) => {
    state.user = user;
    if (!user) {
      resetState();
      el.appShell.classList.add('hidden');
      el.authView.classList.remove('hidden');
      return;
    }

    el.authView.classList.add('hidden');
    el.appShell.classList.remove('hidden');
    await loadUserData();
  });
}

function resetState() {
  state.profile = null;
  state.allWords = [];
  state.dueWords = [];
  state.todayGenerated = [];
  state.todaySentences = [];
  state.studyIndex = 0;
  state.studyCompleted = false;
  state.dailyTopic = '';
  state.dailyQuestions = [];
  state.reviewIndex = 0;
  state.reviewRevealed = false;
}

function renderConfigBanner() {
  const missing = [];
  if (!isFirebaseConfigured()) missing.push('Firebase (`FIREBASE_CONFIG`)');
  if (!isGasConfigured()) missing.push('Proxy Google Apps Script (`GAS_PROXY_URL`)');

  if (missing.length > 0) {
    el.configWarning.innerHTML = `
      <strong class="font-semibold text-amber-200">Configuración pendiente:</strong>
      completa ${missing.join(' y ')} en <code class="px-1 py-0.5 rounded bg-slate-900/70 text-amber-300">js/firebase-config.js</code>.
      Consulta el <code class="px-1 py-0.5 rounded bg-slate-900/70 text-amber-300">README.md</code>.
    `;
    el.configWarning.classList.remove('hidden');
  } else {
    el.configWarning.classList.add('hidden');
  }
}

// --- Eventos ---
function bindEvents() {
  el.authToggleBtn.addEventListener('click', () => {
    state.authMode = state.authMode === 'login' ? 'register' : 'login';
    renderAuthMode();
  });

  el.authForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    el.authError.classList.add('hidden');

    if (!isFirebaseConfigured()) {
      showAuthError('Primero configura tus credenciales de Firebase en js/firebase-config.js.');
      return;
    }

    const email = el.authEmail.value.trim();
    const password = el.authPassword.value;
    setButtonLoading(el.authSubmitBtn, true, state.authMode === 'login' ? 'Ingresando...' : 'Creando cuenta...');

    try {
      if (state.authMode === 'login') {
        await loginUser(email, password);
      } else {
        await registerUser(email, password);
        showToast('Cuenta creada. Completa tu perfil para personalizar tu vocabulario.', 'success');
      }
      el.authForm.reset();
    } catch (error) {
      showAuthError(error.message);
    } finally {
      setButtonLoading(
        el.authSubmitBtn,
        false,
        state.authMode === 'login' ? 'Iniciar sesión' : 'Crear cuenta'
      );
    }
  });

  const handleLogout = async () => {
    await logoutUser();
    showToast('Sesión cerrada.', 'info');
  };
  el.logoutBtn.addEventListener('click', handleLogout);
  el.mobileLogoutBtn?.addEventListener('click', handleLogout);

  el.themeToggleBtn?.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-sidebar-theme') || 'dark';
    const next = current === 'dark' ? 'light' : 'dark';
    applySidebarTheme(next);
  });

  el.navButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      switchTab(btn.dataset.tabTarget);
    });
  });

  el.goProfileFromBannerBtn.addEventListener('click', () => switchTab('profile'));

  el.askQuestionsBtn.addEventListener('click', handleAskDailyQuestions);
  el.refreshQuestionsBtn.addEventListener('click', handleAskDailyQuestions);
  el.generateFromQaBtn.addEventListener('click', () => handleGenerateVocabulary(true));
  el.generateBtn.addEventListener('click', () => handleGenerateVocabulary(false));
  el.toggleStudyModeBtn.addEventListener('click', () => {
    state.studyMode = state.studyMode === 'anki' ? 'list' : 'anki';
    renderTodaySection();
  });

  if (el.voiceSelect) {
    el.voiceSelect.addEventListener('change', (e) => {
      state.preferredVoiceName = e.target.value;
      localStorage.setItem('vocab_voice_name', state.preferredVoiceName);
    });
  }
  if (el.voiceRate) {
    el.voiceRate.value = String(state.preferredVoiceRate);
    el.voiceRate.addEventListener('change', (e) => {
      state.preferredVoiceRate = Number(e.target.value) || 0.82;
      localStorage.setItem('vocab_voice_rate', String(state.preferredVoiceRate));
    });
  }
  if (el.testVoiceBtn) {
    el.testVoiceBtn.addEventListener('click', () => {
      speakEnglish('Hello! I am going to check the engine and wash the dishes today.', el.testVoiceBtn);
    });
  }

  el.profileForm.addEventListener('submit', handleSaveProfile);

  el.loadPresetBtn.addEventListener('click', () => {
    el.profileName.value = el.profileName.value.trim() || 'Wilberto';
    el.profileLevel.value = 'A1';
    el.profileProfessions.value =
      'Maquinista fluvial (motores diésel, cuarto de máquinas), Ingeniero de software (Node.js, Java, MySQL, bases de datos)';
    el.profileRoutine.value =
      'Realizo rondas en el cuarto de máquinas revisando presión de aceite, temperatura y mantenimiento preventivo de motores diésel. En mis ratos de estudio y trabajo programo APIs en Node.js y Java, consulto bases de datos MySQL y depuro código.';
    el.goalIrregular.value = 2;
    el.goalRegular.value = 1;
    el.goalNouns.value = 2;
    showToast('Plantilla cargada. Pulsa "Guardar perfil" para aplicar.', 'info');
  });

  el.librarySearchInput.addEventListener('input', (e) => {
    state.librarySearch = e.target.value.trim().toLowerCase();
    renderLibrary();
  });

  el.libraryFilterSelect.addEventListener('change', (e) => {
    state.libraryFilter = e.target.value;
    renderLibrary();
  });

  // Delegación global para botones de audio (Web Speech API)
  document.addEventListener('click', (e) => {
    const slowBtn = e.target.closest('[data-speak-slow]');
    if (slowBtn) {
      speakEnglish(slowBtn.dataset.speakSlow, slowBtn, 0.65);
      return;
    }
    const speakBtn = e.target.closest('[data-speak]');
    if (speakBtn) {
      speakEnglish(speakBtn.dataset.speak, speakBtn);
    }
  });
}

function renderAuthMode() {
  el.authError.classList.add('hidden');
  if (state.authMode === 'login') {
    el.authTitle.textContent = 'Iniciar sesión';
    el.authSubtitle.textContent = 'Accede a tu vocabulario diario personalizado.';
    el.authSubmitBtn.textContent = 'Iniciar sesión';
    el.authToggleBtn.textContent = '¿Primera vez? Crear cuenta';
  } else {
    el.authTitle.textContent = 'Crear cuenta';
    el.authSubtitle.textContent = 'Regístrate con uno de los correos autorizados.';
    el.authSubmitBtn.textContent = 'Crear cuenta';
    el.authToggleBtn.textContent = '¿Ya tienes cuenta? Inicia sesión';
  }
}

function showAuthError(message) {
  el.authError.textContent = message;
  el.authError.classList.remove('hidden');
}

// --- Carga de datos del usuario ---
async function loadUserData() {
  try {
    const uid = state.user.uid;
    const [profile, allWords, dueWords] = await Promise.all([
      getUserProfile(uid),
      getAllVocabulary(uid),
      getDueVocabulary(uid),
    ]);

    state.profile = profile || { ...DEFAULT_PROFILE };
    state.allWords = allWords;
    state.dueWords = dueWords;
    state.reviewIndex = 0;
    state.reviewRevealed = false;

    renderHeader();
    renderStats();
    populateProfileForm();
    renderTodaySection();
    renderReviewSection();
    renderLibrary();

    // Si es un usuario nuevo sin perfil configurado, llevarlo directo a Perfil
    if (!profile) {
      switchTab('profile');
      showToast('Configura tu perfil y rutina diaria para comenzar.', 'info');
    } else {
      switchTab(state.activeTab);
    }
  } catch (error) {
    console.error(error);
    showToast(`Error cargando datos: ${error.message}`, 'error');
  }
}

function switchTab(tabName) {
  state.activeTab = tabName;

  Object.entries(el.tabPanels).forEach(([key, panel]) => {
    panel.classList.toggle('hidden', key !== tabName);
  });

  el.navButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tabTarget === tabName);
  });
}

function initSidebarTheme() {
  const saved = localStorage.getItem('vocab_sidebar_theme') || 'dark';
  applySidebarTheme(saved);
}

function applySidebarTheme(theme) {
  document.documentElement.setAttribute('data-sidebar-theme', theme);
  localStorage.setItem('vocab_sidebar_theme', theme);
  if (el.themeToggleLabel && el.themeToggleIcon) {
    if (theme === 'dark') {
      el.themeToggleLabel.textContent = 'Cambiar a menú claro';
      el.themeToggleIcon.textContent = '☀️';
    } else {
      el.themeToggleLabel.textContent = 'Cambiar a menú oscuro';
      el.themeToggleIcon.textContent = '🌙';
    }
  }
}

function renderHeader() {
  const displayName = state.profile?.name || state.user?.email?.split('@')[0] || 'Usuario';
  const level = state.profile?.englishLevel || 'A1';
  const levelLabelMap = { A1: 'Principiante A1', A2: 'Básico A2', B1: 'Intermedio B1' };

  el.headerUserName.textContent = displayName;
  el.headerUserLevel.textContent = `Nivel ${level}`;
  if (el.sidebarAvatar) {
    el.sidebarAvatar.textContent = displayName.charAt(0).toUpperCase();
  }
  if (el.greetingTitle) {
    el.greetingTitle.textContent = `¡Hola, ${displayName}! 👋`;
  }
  if (el.greetingLevelPill) {
    el.greetingLevelPill.textContent = levelLabelMap[level] || `Nivel ${level}`;
  }
}

function renderStats() {
  const total = state.allWords.length;
  const due = state.dueWords.length;
  const mastered = state.allWords.filter((w) => (w.sm2?.interval || 0) >= 21).length;
  const reviewedTodayOrUpToDate = total > 0 ? Math.max(0, total - due) : 0;
  const pct = total > 0 ? Math.round((reviewedTodayOrUpToDate / total) * 100) : 0;

  el.statTotal.textContent = String(total);
  el.statDue.textContent = String(due);
  el.statMastered.textContent = String(mastered);

  // Actualizar anillo circular de progreso
  if (el.progressRingArc && el.progressRingPct) {
    const circumference = 251.2;
    const offset = circumference - (pct / 100) * circumference;
    el.progressRingArc.style.strokeDashoffset = String(offset);
    el.progressRingPct.textContent = `${pct}%`;
  }
  if (el.progressRingCaption) {
    const level = state.profile?.englishLevel || 'A1';
    el.progressRingCaption.textContent =
      total === 0
        ? `Nivel actual: ${level} · Empieza tu primera sesión`
        : due === 0
          ? `Nivel actual: ${level} · ¡Al día con tus repasos!`
          : `Nivel actual: ${level} · ${due} pendiente(s) por repasar`;
  }

  el.dueNavBadges.forEach((badge) => {
    if (due > 0) {
      badge.textContent = due > 99 ? '99+' : String(due);
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }
  });
}

// --- Pestaña: Hoy (Preguntas guiadas + Estudio 1 a 1 estilo Anki) ---
function getTodayStudyDeck() {
  return [...state.todaySentences, ...state.todayGenerated];
}

function renderTodaySection() {
  const goal = state.profile?.dailyGoal || DEFAULT_PROFILE.dailyGoal;
  const totalGoal =
    Number(goal.irregularVerbs || 0) + Number(goal.regularVerbs || 0) + Number(goal.nouns || 0);

  el.dailyGoalSummary.textContent = `${goal.irregularVerbs} irregulares · ${goal.regularVerbs} regulares · ${goal.nouns} sustantivos (${totalGoal} palabras) + 4 oraciones cotidianas`;

  const isProfileComplete =
    Boolean(state.profile?.name) &&
    Array.isArray(state.profile?.professions) &&
    state.profile.professions.length > 0;

  el.profileIncompleteBanner.classList.toggle('hidden', isProfileComplete);

  const deck = getTodayStudyDeck();

  if (deck.length === 0) {
    el.todayStudyBar.classList.add('hidden');
    el.todayListWrapper.classList.add('hidden');
    el.todayAnkiContainer.innerHTML = `
      <div class="rounded-2xl border border-dashed border-slate-300 bg-white/70 p-6 text-center">
        <p class="text-sm text-slate-500">
          Pulsa <strong class="text-indigo-600">Hacerme preguntas de hoy</strong> para contarme en español
          sobre tu día y recibir <strong class="text-indigo-600">oraciones cotidianas</strong> +
          <strong class="text-slate-800">vocabulario clave</strong> tarjeta por tarjeta.
        </p>
      </div>
    `;
    return;
  }

  el.todayStudyBar.classList.remove('hidden');
  el.toggleStudyModeBtn.textContent =
    state.studyMode === 'anki' ? 'Ver todas en lista' : 'Volver al modo 1 a 1';

  if (state.studyMode === 'list') {
    el.todayAnkiContainer.innerHTML = '';
    el.todayListWrapper.classList.remove('hidden');
    el.todayStudyProgress.textContent = `${deck.length} tarjetas generadas hoy`;

    if (state.todaySentences.length > 0) {
      el.todaySentencesSection.classList.remove('hidden');
      el.todaySentencesContainer.innerHTML = state.todaySentences
        .map((item) => renderVocabCardHtml(item))
        .join('');
    } else {
      el.todaySentencesSection.classList.add('hidden');
      el.todaySentencesContainer.innerHTML = '';
    }

    if (state.todayGenerated.length > 0) {
      el.todayWordsHeading.classList.remove('hidden');
      el.todayCardsContainer.innerHTML = state.todayGenerated
        .map((word) => renderVocabCardHtml(word))
        .join('');
    } else {
      el.todayWordsHeading.classList.add('hidden');
      el.todayCardsContainer.innerHTML = '';
    }
    return;
  }

  // Modo Anki: 1 tarjeta a la vez
  el.todayListWrapper.classList.add('hidden');

  if (state.studyCompleted || state.studyIndex >= deck.length) {
    el.todayStudyProgress.textContent = `Completado (${deck.length} de ${deck.length})`;
    el.todayAnkiContainer.innerHTML = `
      <div class="vocab-card rounded-2xl p-7 text-center space-y-4">
        <div class="mx-auto w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center text-2xl font-bold">
          ✓
        </div>
        <div>
          <h3 class="text-lg font-bold text-slate-900">¡Sesión de hoy completada!</h3>
          <p class="mt-1.5 text-sm text-slate-500">
            Entendiste las ${deck.length} tarjetas de hoy. Ya están guardadas en tu biblioteca y listas para tu repaso SM-2.
          </p>
        </div>
        <div class="flex flex-col sm:flex-row justify-center gap-2.5 pt-1">
          <button
            id="restart-today-study-btn"
            type="button"
            class="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-sm font-semibold text-slate-700 transition"
          >
            Repasar esta sesión otra vez
          </button>
          <button
            id="go-sm2-review-btn"
            type="button"
            class="btn-brand px-4 py-2.5 rounded-xl text-sm font-semibold"
          >
            Ir a Repaso SM-2
          </button>
        </div>
      </div>
    `;

    document.getElementById('restart-today-study-btn')?.addEventListener('click', () => {
      state.studyIndex = 0;
      state.studyCompleted = false;
      renderTodaySection();
    });
    document.getElementById('go-sm2-review-btn')?.addEventListener('click', () => {
      switchTab('review');
    });
    return;
  }

  const currentItem = deck[state.studyIndex];
  const pct = Math.round(((state.studyIndex + 1) / deck.length) * 100);
  el.todayStudyProgress.textContent = `Tarjeta ${state.studyIndex + 1} de ${deck.length}`;

  el.todayAnkiContainer.innerHTML = `
    <div class="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
      <div class="h-full bg-indigo-600 transition-all duration-300" style="width: ${pct}%"></div>
    </div>

    ${renderVocabCardHtml(currentItem, true)}

    <div class="flex items-center gap-2.5">
      <button
        id="today-prev-btn"
        type="button"
        ${state.studyIndex === 0 ? 'disabled' : ''}
        class="px-4 py-3.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-sm font-semibold transition ${state.studyIndex === 0 ? 'opacity-40 cursor-not-allowed' : ''}"
      >
        ← Anterior
      </button>
      <button
        id="today-understood-btn"
        type="button"
        class="btn-brand flex-1 py-3.5 px-4 rounded-xl font-semibold text-sm"
      >
        ${state.studyIndex + 1 === deck.length ? 'Sí, la entendí · Finalizar sesión ✓' : 'Sí, la entendí → Siguiente'}
      </button>
    </div>
  `;

  document.getElementById('today-prev-btn')?.addEventListener('click', () => {
    if (state.studyIndex > 0) {
      state.studyIndex -= 1;
      renderTodaySection();
    }
  });

  document.getElementById('today-understood-btn')?.addEventListener('click', () => {
    if (state.studyIndex + 1 >= deck.length) {
      state.studyCompleted = true;
    } else {
      state.studyIndex += 1;
    }
    renderTodaySection();
  });
}

async function handleAskDailyQuestions() {
  if (state.isAskingQuestions || state.isGenerating) return;

  if (!state.profile?.name || !state.profile?.professions?.length) {
    showToast('Primero completa y guarda tu perfil (nombre y profesiones).', 'error');
    switchTab('profile');
    return;
  }

  state.isAskingQuestions = true;
  setButtonLoading(el.askQuestionsBtn, true, 'Preparando preguntas...');
  el.generateStatus.classList.remove('hidden');
  el.generateStatus.textContent = 'Pensando preguntas cotidianas para tu sesión de hoy...';

  try {
    const customTopic = el.customTopicInput.value.trim();
    const { topic, questions } = await requestDailyQuestions({
      userEmail: state.user.email,
      profile: {
        name: state.profile.name,
        englishLevel: state.profile.englishLevel,
        professions: state.profile.professions,
        dailyRoutine: state.profile.dailyRoutine,
      },
      customTopic,
    });

    if (!questions.length) {
      throw new Error('No se recibieron preguntas. Intenta de nuevo.');
    }

    state.dailyTopic = topic;
    state.dailyQuestions = questions;
    renderDailyQuestionsPanel();
  } catch (error) {
    console.error(error);
    showToast(error.message, 'error');
  } finally {
    state.isAskingQuestions = false;
    el.generateStatus.classList.add('hidden');
    setButtonLoading(el.askQuestionsBtn, false, 'Hacerme preguntas de hoy');
  }
}

function renderDailyQuestionsPanel() {
  el.dailyTopicBadge.textContent = `Tema: ${state.dailyTopic}`;
  el.dailyQuestionsList.innerHTML = state.dailyQuestions
    .map(
      (q, index) => `
      <div class="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2">
        <label for="daily-answer-${index}" class="block text-sm font-semibold text-slate-800">
          ${index + 1}. ${escapeHtml(q)}
        </label>
        <textarea
          id="daily-answer-${index}"
          data-qa-index="${index}"
          rows="2"
          maxlength="300"
          placeholder="Cuéntame brevemente en español..."
          class="w-full rounded-lg bg-white border border-slate-200 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 resize-y"
        ></textarea>
      </div>
    `
    )
    .join('');

  el.dailyQaPanel.classList.remove('hidden');
}

async function handleGenerateVocabulary(useQaContext = false) {
  if (state.isGenerating) return;

  if (!state.profile?.name || !state.profile?.professions?.length) {
    showToast('Primero completa y guarda tu perfil (nombre y profesiones).', 'error');
    switchTab('profile');
    return;
  }

  const goal = state.profile.dailyGoal || DEFAULT_PROFILE.dailyGoal;
  const totalRequested =
    Number(goal.irregularVerbs || 0) + Number(goal.regularVerbs || 0) + Number(goal.nouns || 0);
  if (totalRequested <= 0) {
    showToast('Tu meta diaria debe incluir al menos 1 palabra.', 'error');
    switchTab('profile');
    return;
  }

  let dailyContext = null;
  const customTopic = el.customTopicInput.value.trim();

  if (useQaContext && state.dailyQuestions.length > 0) {
    const qa = state.dailyQuestions.map((question, idx) => {
      const inputEl = document.getElementById(`daily-answer-${idx}`);
      return {
        question,
        answer: inputEl ? inputEl.value.trim() : '',
      };
    });
    dailyContext = {
      topic: state.dailyTopic,
      customTopic,
      qa,
    };
  } else if (customTopic) {
    dailyContext = {
      topic: customTopic,
      customTopic,
      qa: [],
    };
  }

  state.isGenerating = true;
  setButtonLoading(el.generateBtn, true, 'Generando...');
  setButtonLoading(el.generateFromQaBtn, true, 'Creando tu sesión...');
  el.generateStatus.classList.remove('hidden');

  try {
    el.generateStatus.textContent = '1/3 Consultando tus palabras y frases guardadas para evitar repeticiones...';
    const excludeWords = await getExcludeWords(state.user.uid);

    el.generateStatus.textContent = '2/3 Creando tus oraciones cotidianas y vocabulario con Gemini...';
    const { words, sentences } = await requestDailyVocabulary({
      userEmail: state.user.email,
      profile: {
        name: state.profile.name,
        englishLevel: state.profile.englishLevel,
        professions: state.profile.professions,
        dailyRoutine: state.profile.dailyRoutine,
        dailyGoal: state.profile.dailyGoal,
      },
      excludeWords,
      dailyContext,
      sentenceCount: 4,
    });

    el.generateStatus.textContent = '3/3 Verificando duplicados y guardando en Firestore...';
    const [wordResult, sentenceResult] = await Promise.all([
      saveGeneratedWords(state.user.uid, words),
      saveGeneratedSentences(state.user.uid, sentences),
    ]);

    const totalSaved = wordResult.saved.length + sentenceResult.saved.length;
    const totalSkipped = wordResult.skippedCount + sentenceResult.skippedCount;

    if (totalSaved === 0) {
      showToast(
        'Todas las palabras y oraciones devueltas ya existían en tu biblioteca. Intenta generar nuevamente.',
        'info'
      );
    } else {
      state.todayGenerated = [...wordResult.saved, ...state.todayGenerated];
      state.todaySentences = [...sentenceResult.saved, ...state.todaySentences];
      state.studyMode = 'anki';
      state.studyIndex = 0;
      state.studyCompleted = false;

      const [allWords, dueWords] = await Promise.all([
        getAllVocabulary(state.user.uid),
        getDueVocabulary(state.user.uid),
      ]);
      state.allWords = allWords;
      state.dueWords = dueWords;

      el.dailyQaPanel.classList.add('hidden');
      renderStats();
      renderTodaySection();
      renderReviewSection();
      renderLibrary();

      const skippedMsg = totalSkipped > 0 ? ` (${totalSkipped} duplicada(s) descartada(s))` : '';
      showToast(
        `¡Sesión lista! ${sentenceResult.saved.length} oraciones + ${wordResult.saved.length} palabras guardadas.${skippedMsg}`,
        'success'
      );
    }
  } catch (error) {
    console.error(error);
    showToast(error.message, 'error');
  } finally {
    state.isGenerating = false;
    el.generateStatus.classList.add('hidden');
    setButtonLoading(el.generateBtn, false, 'Generar directo');
    setButtonLoading(el.generateFromQaBtn, false, 'Generar mi vocabulario y oraciones de hoy');
  }
}

function renderVocabCardHtml(item, showSlowButton = false) {
  const meta = TYPE_META[item.type] || TYPE_META.noun;
  const safeWord = escapeHtml(item.word);
  const safePhonetic = escapeHtml(item.phonetic || '');
  const safeTranslation = escapeHtml(item.translation || '');
  const safeExample = escapeHtml(item.exampleContext || '');
  const safeExampleEs = escapeHtml(item.exampleTranslation || '');

  const formsHtml = item.forms
    ? `
      <div class="grid grid-cols-3 gap-2 mt-3 p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-center">
        <div>
          <span class="block text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Base</span>
          <span class="text-sm font-bold text-slate-800">${escapeHtml(item.forms.base || '-')}</span>
        </div>
        <div>
          <span class="block text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Past</span>
          <span class="text-sm font-bold text-amber-600">${escapeHtml(item.forms.past || '-')}</span>
        </div>
        <div>
          <span class="block text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Participle</span>
          <span class="text-sm font-bold text-indigo-600">${escapeHtml(item.forms.participle || '-')}</span>
        </div>
      </div>
    `
    : '';

  return `
    <article class="vocab-card rounded-2xl p-5 sm:p-6">
      <div class="flex items-start justify-between gap-3">
        <div>
          <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${meta.badgeClass}">
            ${meta.label}
          </span>
          <h3 class="mt-2.5 text-2xl font-extrabold tracking-tight text-slate-900">${safeWord}</h3>
          ${safePhonetic ? `<p class="text-sm text-indigo-600 font-mono mt-0.5">${safePhonetic}</p>` : ''}
        </div>
        <div class="flex items-center gap-2 shrink-0">
          ${
            showSlowButton
              ? `
                <button
                  type="button"
                  data-speak-slow="${escapeAttr(item.word)}"
                  title="Escuchar más lento"
                  class="px-2.5 h-11 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 text-xs font-semibold transition"
                >
                  🐢 Lento
                </button>
              `
              : ''
          }
          <button
            type="button"
            data-speak="${escapeAttr(item.word)}"
            aria-label="Escuchar pronunciación de ${safeWord}"
            class="w-11 h-11 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-600 flex items-center justify-center transition"
          >
            ${speakerIconSvg()}
          </button>
        </div>
      </div>

      <p class="mt-3 text-base font-bold text-emerald-600">${safeTranslation}</p>
      ${formsHtml}

      <div class="mt-4 pt-3.5 border-t border-slate-100">
        <div class="flex items-start justify-between gap-2">
          <p class="text-sm font-medium text-slate-800 leading-relaxed">"${safeExample}"</p>
          <button
            type="button"
            data-speak="${escapeAttr(item.exampleContext)}"
            aria-label="Escuchar ejemplo en inglés"
            class="shrink-0 w-8 h-8 rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-600 hover:text-indigo-600 flex items-center justify-center transition"
          >
            ${speakerIconSvg('w-4 h-4')}
          </button>
        </div>
        <p class="mt-1 text-xs text-slate-500">${safeExampleEs}</p>
      </div>
    </article>
  `;
}

// --- Pestaña: Repaso de Hoy (SM-2) ---
function renderReviewSection() {
  if (state.dueWords.length === 0) {
    el.reviewContainer.innerHTML = `
      <div class="vocab-card rounded-2xl p-8 text-center">
        <div class="mx-auto w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center text-2xl font-bold mb-4">
          ✓
        </div>
        <h3 class="text-lg font-bold text-slate-900">¡Repaso al día!</h3>
        <p class="mt-2 text-sm text-slate-500">
          No tienes tarjetas pendientes para hoy. Genera nuevas palabras en
          <strong class="text-indigo-600">Inicio</strong> o vuelve mañana.
        </p>
      </div>
    `;
    return;
  }

  if (state.reviewIndex >= state.dueWords.length) {
    state.reviewIndex = 0;
  }

  const card = state.dueWords[state.reviewIndex];
  const meta = TYPE_META[card.type] || TYPE_META.noun;
  const previews = previewSm2Intervals(card.sm2);
  const progressText = `Tarjeta ${state.reviewIndex + 1} de ${state.dueWords.length}`;

  const formsHtml = card.forms
    ? `
      <div class="grid grid-cols-3 gap-2 mt-4 p-3 rounded-xl bg-slate-50 border border-slate-200 text-center">
        <div>
          <span class="block text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Base</span>
          <span class="text-sm font-bold text-slate-800">${escapeHtml(card.forms.base || '-')}</span>
        </div>
        <div>
          <span class="block text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Past</span>
          <span class="text-sm font-bold text-amber-600">${escapeHtml(card.forms.past || '-')}</span>
        </div>
        <div>
          <span class="block text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Participle</span>
          <span class="text-sm font-bold text-indigo-600">${escapeHtml(card.forms.participle || '-')}</span>
        </div>
      </div>
    `
    : '';

  el.reviewContainer.innerHTML = `
    <div class="flex items-center justify-between text-xs font-medium text-slate-500 mb-3 px-1">
      <span>${progressText}</span>
      <span>Repeticiones: ${card.sm2?.repetition ?? 0} · EF: ${card.sm2?.efactor ?? 2.5}</span>
    </div>

    <div class="vocab-card rounded-2xl p-5 sm:p-7">
      <div class="flex items-center justify-between gap-3">
        <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${meta.badgeClass}">
          ${meta.label}
        </span>
        <div class="flex items-center gap-2">
          <button
            type="button"
            data-speak-slow="${escapeAttr(card.word)}"
            title="Escuchar más lento"
            class="px-2.5 h-11 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 text-xs font-semibold transition"
          >
            🐢 Lento
          </button>
          <button
            type="button"
            data-speak="${escapeAttr(card.word)}"
            aria-label="Escuchar pronunciación"
            class="w-11 h-11 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-600 flex items-center justify-center transition"
          >
            ${speakerIconSvg()}
          </button>
        </div>
      </div>

      <div class="my-7 text-center">
        <h2 class="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900">${escapeHtml(card.word)}</h2>
        ${card.phonetic ? `<p class="mt-2 text-base font-mono text-indigo-600">${escapeHtml(card.phonetic)}</p>` : ''}
      </div>

      ${
        !state.reviewRevealed
          ? `
            <button
              id="reveal-answer-btn"
              type="button"
              class="btn-brand w-full py-3.5 rounded-xl font-semibold text-sm"
            >
              Mostrar respuesta
            </button>
          `
          : `
            <div class="border-t border-slate-100 pt-5 space-y-4">
              <div class="text-center">
                <p class="text-xl font-bold text-emerald-600">${escapeHtml(card.translation)}</p>
              </div>
              ${formsHtml}
              <div class="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
                <div class="flex items-start justify-between gap-2">
                  <p class="text-sm font-medium text-slate-800 leading-relaxed">"${escapeHtml(card.exampleContext)}"</p>
                  <button
                    type="button"
                    data-speak="${escapeAttr(card.exampleContext)}"
                    aria-label="Escuchar oración de ejemplo"
                    class="shrink-0 w-8 h-8 rounded-lg bg-white hover:bg-indigo-50 border border-slate-200 text-slate-600 hover:text-indigo-600 flex items-center justify-center transition"
                  >
                    ${speakerIconSvg('w-4 h-4')}
                  </button>
                </div>
                <p class="mt-1.5 text-xs text-slate-500">${escapeHtml(card.exampleTranslation)}</p>
              </div>

              <div class="pt-2">
                <p class="text-xs text-center font-medium text-slate-500 mb-2.5">¿Qué tan bien la recordaste?</p>
                <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button type="button" data-rate="1" class="py-2.5 px-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 transition">
                    <span class="block text-sm font-bold">Otra vez</span>
                    <span class="block text-[11px] opacity-80">${previews[1]}</span>
                  </button>
                  <button type="button" data-rate="3" class="py-2.5 px-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-700 transition">
                    <span class="block text-sm font-bold">Difícil</span>
                    <span class="block text-[11px] opacity-80">${previews[3]}</span>
                  </button>
                  <button type="button" data-rate="4" class="py-2.5 px-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 transition">
                    <span class="block text-sm font-bold">Bien</span>
                    <span class="block text-[11px] opacity-80">${previews[4]}</span>
                  </button>
                  <button type="button" data-rate="5" class="py-2.5 px-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 transition">
                    <span class="block text-sm font-bold">Fácil</span>
                    <span class="block text-[11px] opacity-80">${previews[5]}</span>
                  </button>
                </div>
              </div>
            </div>
          `
      }
    </div>
  `;

  const revealBtn = document.getElementById('reveal-answer-btn');
  if (revealBtn) {
    revealBtn.addEventListener('click', () => {
      state.reviewRevealed = true;
      renderReviewSection();
    });
  }

  el.reviewContainer.querySelectorAll('[data-rate]').forEach((btn) => {
    btn.addEventListener('click', () => handleRateCard(card, Number(btn.dataset.rate)));
  });
}

async function handleRateCard(card, quality) {
  try {
    const nextSm2 = calculateSm2(card.sm2, quality);
    await updateWordSm2(state.user.uid, card.id, nextSm2);

    // Actualizar estado local sin necesidad de recargar todo Firestore
    state.dueWords = state.dueWords.filter((w) => w.id !== card.id);
    state.allWords = state.allWords.map((w) => (w.id === card.id ? { ...w, sm2: nextSm2 } : w));
    state.reviewRevealed = false;
    state.reviewIndex = 0;

    renderStats();
    renderReviewSection();
    renderLibrary();

    showToast(`Próximo repaso de "${card.word}": ${nextSm2.nextReviewDate}`, 'success');
  } catch (error) {
    console.error(error);
    showToast(`No se pudo guardar el repaso: ${error.message}`, 'error');
  }
}

// --- Pestaña: Biblioteca ---
function renderLibrary() {
  const filtered = state.allWords.filter((item) => {
    const matchesType = state.libraryFilter === 'all' || item.type === state.libraryFilter;
    const query = state.librarySearch;
    const matchesQuery =
      !query ||
      item.word.toLowerCase().includes(query) ||
      (item.translation || '').toLowerCase().includes(query) ||
      (item.exampleContext || '').toLowerCase().includes(query);
    return matchesType && matchesQuery;
  });

  if (filtered.length === 0) {
    el.libraryList.innerHTML = `
      <div class="rounded-2xl border border-dashed border-slate-300 bg-white/70 p-6 text-center text-sm text-slate-500">
        No se encontraron palabras con ese filtro.
      </div>
    `;
    return;
  }

  el.libraryList.innerHTML = filtered
    .map((item) => {
      const meta = TYPE_META[item.type] || TYPE_META.noun;
      return `
        <div class="vocab-card rounded-2xl p-4">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <h4 class="text-lg font-bold text-slate-900">${escapeHtml(item.word)}</h4>
                <span class="px-2 py-0.5 rounded-full text-[11px] font-semibold border ${meta.badgeClass}">
                  ${meta.label}
                </span>
              </div>
              <p class="text-sm font-semibold text-emerald-600 mt-0.5">${escapeHtml(item.translation)}</p>
              ${
                item.forms
                  ? `<p class="text-xs text-slate-600 mt-1 font-mono">${escapeHtml(item.forms.base)} → ${escapeHtml(item.forms.past)} → ${escapeHtml(item.forms.participle)}</p>`
                  : ''
              }
              <p class="text-xs text-slate-500 mt-1.5">"${escapeHtml(item.exampleContext)}"</p>
              <p class="text-[11px] text-slate-400 mt-2">
                Próximo repaso: <span class="text-slate-700 font-medium">${escapeHtml(item.sm2?.nextReviewDate || '-')}</span>
                · Intervalo: ${item.sm2?.interval ?? 0}d
              </p>
            </div>
            <div class="flex flex-col gap-2 shrink-0">
              <button
                type="button"
                data-speak="${escapeAttr(item.word)}"
                aria-label="Escuchar ${escapeHtml(item.word)}"
                class="w-9 h-9 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-600 flex items-center justify-center transition"
              >
                ${speakerIconSvg('w-4 h-4')}
              </button>
              <button
                type="button"
                data-delete-word="${escapeAttr(item.id)}"
                aria-label="Eliminar ${escapeHtml(item.word)}"
                class="w-9 h-9 rounded-xl bg-slate-100 hover:bg-rose-50 border border-slate-200 hover:border-rose-200 text-slate-400 hover:text-rose-600 flex items-center justify-center transition text-xs"
                title="Eliminar palabra"
              >
                ✕
              </button>
            </div>
          </div>
        </div>
      `;
    })
    .join('');

  el.libraryList.querySelectorAll('[data-delete-word]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const wordId = btn.dataset.deleteWord;
      const target = state.allWords.find((w) => w.id === wordId);
      if (!confirm(`¿Eliminar "${target?.word || wordId}" de tu vocabulario?`)) return;

      try {
        await deleteVocabularyWord(state.user.uid, wordId);
        state.allWords = state.allWords.filter((w) => w.id !== wordId);
        state.dueWords = state.dueWords.filter((w) => w.id !== wordId);
        state.todayGenerated = state.todayGenerated.filter((w) => w.id !== wordId);
        state.todaySentences = state.todaySentences.filter((w) => w.id !== wordId);
        renderStats();
        renderTodaySection();
        renderReviewSection();
        renderLibrary();
        showToast('Palabra eliminada.', 'info');
      } catch (error) {
        showToast(`Error al eliminar: ${error.message}`, 'error');
      }
    });
  });
}

// --- Pestaña: Perfil ---
function populateProfileForm() {
  const p = state.profile || DEFAULT_PROFILE;
  el.profileName.value = p.name || '';
  el.profileLevel.value = p.englishLevel || 'A1';
  el.profileProfessions.value = Array.isArray(p.professions) ? p.professions.join(', ') : '';
  el.profileRoutine.value = p.dailyRoutine || '';
  el.goalIrregular.value = p.dailyGoal?.irregularVerbs ?? 2;
  el.goalRegular.value = p.dailyGoal?.regularVerbs ?? 1;
  el.goalNouns.value = p.dailyGoal?.nouns ?? 2;
}

async function handleSaveProfile(e) {
  e.preventDefault();
  setButtonLoading(el.saveProfileBtn, true, 'Guardando...');

  const professions = el.profileProfessions.value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (!el.profileName.value.trim() || professions.length === 0) {
    setButtonLoading(el.saveProfileBtn, false, 'Guardar perfil');
    showToast('Ingresa tu nombre y al menos una profesión o interés.', 'error');
    return;
  }

  try {
    const saved = await saveUserProfile(state.user.uid, {
      name: el.profileName.value.trim(),
      englishLevel: el.profileLevel.value,
      professions,
      dailyRoutine: el.profileRoutine.value.trim(),
      dailyGoal: {
        irregularVerbs: Number(el.goalIrregular.value),
        regularVerbs: Number(el.goalRegular.value),
        nouns: Number(el.goalNouns.value),
      },
    });

    state.profile = saved;
    renderHeader();
    renderTodaySection();
    showToast('Perfil guardado correctamente.', 'success');
  } catch (error) {
    console.error(error);
    showToast(`Error al guardar perfil: ${error.message}`, 'error');
  } finally {
    setButtonLoading(el.saveProfileBtn, false, 'Guardar perfil');
  }
}

// --- Web Speech API (Selección inteligente de voz natural en-US + velocidad pausada) ---
let cachedVoices = [];

function scoreEnglishVoice(voice) {
  let score = 0;
  const name = voice.name || '';
  const lang = voice.lang || '';

  if (lang === 'en-US') score += 40;
  else if (lang.startsWith('en-')) score += 20;
  else return -1;

  // Priorizar fuertemente voces neuronales / naturales (Edge Online, Google, Apple Enhanced)
  if (/natural|neural|online/i.test(name)) score += 60;
  if (/ava|andrew|aria|jenny|emma|brian|guy|samantha|siri|enhanced|premium/i.test(name)) score += 35;
  if (/google us english/i.test(name)) score += 50;
  if (/google/i.test(name)) score += 25;

  // Penalizar voces antiguas robóticas de escritorio
  if (/desktop|david|zira|mark|espeak/i.test(name)) score -= 35;

  return score;
}

function getRankedEnglishVoices() {
  if (!('speechSynthesis' in window)) return [];
  const all = window.speechSynthesis.getVoices();
  if (all.length > 0) {
    cachedVoices = all;
  }
  return cachedVoices
    .filter((v) => v.lang && v.lang.toLowerCase().startsWith('en'))
    .sort((a, b) => scoreEnglishVoice(b) - scoreEnglishVoice(a));
}

function populateVoiceSelector() {
  if (!el.voiceSelect) return;
  const englishVoices = getRankedEnglishVoices();
  const current = state.preferredVoiceName;

  el.voiceSelect.innerHTML =
    '<option value="">Automática (más natural)</option>' +
    englishVoices
      .map((v) => {
        const selected = v.name === current ? 'selected' : '';
        return `<option value="${escapeAttr(v.name)}" ${selected}>${escapeHtml(v.name)} (${escapeHtml(v.lang)})</option>`;
      })
      .join('');
}

function initSpeechVoices() {
  if (!('speechSynthesis' in window)) return;
  populateVoiceSelector();
  window.speechSynthesis.onvoiceschanged = () => {
    populateVoiceSelector();
  };
}

function speakEnglish(text, buttonEl, overrideRate = null) {
  if (!('speechSynthesis' in window)) {
    showToast('Tu navegador no soporta síntesis de voz (Web Speech API).', 'error');
    return;
  }

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'en-US';
  utterance.rate = overrideRate ?? state.preferredVoiceRate ?? 0.82;
  utterance.pitch = 1.0;

  const englishVoices = getRankedEnglishVoices();
  const selectedVoice =
    (state.preferredVoiceName && englishVoices.find((v) => v.name === state.preferredVoiceName)) ||
    englishVoices[0] ||
    null;

  if (selectedVoice) {
    utterance.voice = selectedVoice;
    utterance.lang = selectedVoice.lang || 'en-US';
  }

  if (buttonEl) {
    buttonEl.classList.add('speaking');
    utterance.onend = () => buttonEl.classList.remove('speaking');
    utterance.onerror = () => buttonEl.classList.remove('speaking');
  }

  window.speechSynthesis.speak(utterance);
}

// --- Utilidades de UI ---
function setButtonLoading(button, isLoading, label) {
  button.disabled = isLoading;
  button.textContent = label;
  button.classList.toggle('opacity-70', isLoading);
  button.classList.toggle('cursor-not-allowed', isLoading);
}

function showToast(message, type = 'info') {
  const styles = {
    success: 'bg-emerald-600 border-emerald-500 text-white',
    error: 'bg-rose-600 border-rose-500 text-white',
    info: 'bg-slate-900 border-slate-700 text-white',
  };

  const toast = document.createElement('div');
  toast.className = `toast-enter fixed bottom-20 sm:bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-sm w-[calc(100%-2rem)] px-4 py-3 rounded-xl border shadow-xl text-sm ${styles[type] || styles.info}`;
  toast.textContent = message;

  el.toastContainer.innerHTML = '';
  el.toastContainer.appendChild(toast);

  setTimeout(() => {
    toast.remove();
  }, 4200);
}

function speakerIconSvg(sizeClass = 'w-5 h-5') {
  return `
    <svg class="${sizeClass}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
      <path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>
    </svg>
  `;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttr(str) {
  return escapeHtml(str).replace(/\n/g, ' ');
}

init();
