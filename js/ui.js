/**
 * English Master AI — Controlador principal de Interfaz.
 * Secciones: Inicio, Lecciones (3 tiempos interactivos + 5 oraciones + Anki 1 a 1),
 * Roleplay (4 turnos IA + 4 usuario), Exámenes, ¿Cómo se dice?, Progreso (SM-2 + Biblioteca),
 * Perfil y Configuración.
 */

import { isFirebaseConfigured, isGasConfigured } from './firebase-config.js?v=10';
import { loginUser, logoutUser, registerUser, subscribeAuth } from './auth.js?v=10';
import {
  DEFAULT_PROFILE,
  deleteVocabularyWord,
  getAllVocabulary,
  getDueVocabulary,
  getExcludeWords,
  getUserAppData,
  getUserProfile,
  parseTenseExamples,
  saveGeneratedSentences,
  saveGeneratedWords,
  saveUserAppData,
  saveUserProfile,
  updateWordSm2,
} from './db.js?v=10';
import {
  requestDailyVocabulary,
  requestGradeMonologue,
  requestHowToSay,
  requestLessonExam,
  requestLookupWord,
  requestMediaRecommendations,
  requestMonologuePrompt,
  requestReadingStory,
  requestRoleplayTurn,
} from './api.js?v=10';
import {
  lookupWordLocal,
  registerDictionaryEntries,
  wrapEnglishWords,
} from './dictionary.js?v=10';
import { calculateAnkiSm2, getLocalDateString, previewSm2Intervals } from './sm2.js?v=10';

const AVAILABLE_GENRES = [
  'Ciencia Ficción',
  'Aventura',
  'Misterio / Suspenso',
  'Tecnología',
  'Comedia',
  'Fantasía',
  'Acción',
  'Drama',
  'Historia real',
  'Vida cotidiana',
  'Romance',
];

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
    label: 'Oración cotidiana',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
};

const TENSE_LABELS = {
  base: 'Presente (Base)',
  past: 'Pasado (Past)',
  participle: 'Participio (Participle)',
};

const state = {
  user: null,
  profile: null,
  allWords: [],
  dueWords: [],
  lessonTitle: '',
  todayGenerated: [],
  todaySentences: [],
  studyMode: 'anki',
  studyIndex: 0,
  studyCompleted: false,
  selectedTenses: {}, // { [wordId]: 'base' | 'past' | 'participle' }
  preferredVoiceName: localStorage.getItem('vocab_voice_name') || '',
  preferredVoiceRate: Number(localStorage.getItem('vocab_voice_rate')) || 0.82,
  activeTab: 'dashboard',
  progressSubtab: 'review',
  authMode: 'login',
  reviewIndex: 0,
  reviewRevealed: false,
  reviewDirection: localStorage.getItem('vocab_review_dir') || 'mixed', // 'mixed' | 'es-en' | 'en-es'
  reviewCardCounter: 0,
  sessionRepeats: {}, // { [wordId]: number } contador de repeticiones en la sesión actual
  librarySearch: '',
  libraryFilter: 'all',
  isGenerating: false,
  // Monólogo
  monologue: {
    loadingPrompt: false,
    loadingGrade: false,
    prompt: null,
    evaluation: null,
  },
  // Roleplay state (4 AI turns + 4 User turns)
  roleplay: {
    active: false,
    loading: false,
    scenarioTitle: '',
    userTurnNumber: 0,
    history: [], // { role: 'ai' | 'user', text, translation?, correction? }
    suggestedReplyEn: '',
    isFinished: false,
    finalScore: null,
    finalFeedbackEs: '',
  },
  // Exam state
  exam: {
    loading: false,
    title: '',
    questions: [],
    answers: {}, // { [qIndex]: selectedOptionIndex }
    submitted: false,
  },
  // ¿Cómo se dice? history
  howToSayHistory: [],
  // Música y TV (Sincronizado en Firestore entre Celular y PC + listas persistentes)
  songsList: [],
  selectedSongIndex: 0,
  shortVideosList: [],
  selectedVideoIndex: 0,
  activeSeries: null,
  completedSeries: [],
  selectedCompletedSeriesIndex: -1,
  isLoadingSong: false,
  isLoadingVideo: false,
  isLoadingSeries: false,
  // Consejos de gramática y lecciones extra de errores (Sincronizados en Firestore)
  grammarTips: [],
  extraLessons: [],
  // Lecturas cortas (Lista persistente sincronizada en Firestore)
  reading: {
    loading: false,
    list: [],
    selectedIndex: 0,
  },
  // Géneros favoritos (Sincronizados en Firestore)
  favoriteGenres: ['Aventura', 'Ciencia Ficción', 'Misterio / Suspenso'],
  customGenresText: '',
};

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
  dashboardLessonTitle: document.getElementById('dashboard-lesson-title'),
  dashStatusLesson: document.getElementById('dash-status-lesson'),
  themeToggleBtn: document.getElementById('theme-toggle-btn'),
  themeToggleLabel: document.getElementById('theme-toggle-label'),
  themeToggleIcon: document.getElementById('theme-toggle-icon'),
  logoutBtn: document.getElementById('logout-btn'),
  mobileLogoutBtn: document.getElementById('mobile-logout-btn'),

  navButtons: document.querySelectorAll('[data-tab-target]'),
  dueNavBadges: document.querySelectorAll('[data-due-badge]'),
  tabPanels: {
    dashboard: document.getElementById('tab-dashboard'),
    lessons: document.getElementById('tab-lessons'),
    reading: document.getElementById('tab-reading'),
    roleplay: document.getElementById('tab-roleplay'),
    exams: document.getElementById('tab-exams'),
    howtosay: document.getElementById('tab-howtosay'),
    media: document.getElementById('tab-media'),
    monologue: document.getElementById('tab-monologue'),
    progress: document.getElementById('tab-progress'),
    profile: document.getElementById('tab-profile'),
    settings: document.getElementById('tab-settings'),
  },

  statTotal: document.getElementById('stat-total'),
  statDue: document.getElementById('stat-due'),
  statMastered: document.getElementById('stat-mastered'),
  dailyGoalSummary: document.getElementById('daily-goal-summary'),
  profileIncompleteBanner: document.getElementById('profile-incomplete-banner'),
  goProfileFromBannerBtn: document.getElementById('go-profile-from-banner'),
  generateBtn: document.getElementById('generate-btn'),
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
  lessonGrammarTips: document.getElementById('lesson-grammar-tips'),
  extraLessonsContainer: document.getElementById('extra-lessons-container'),

  // Roleplay
  startRoleplayBtn: document.getElementById('start-roleplay-btn'),
  roleplayScenarioSubtitle: document.getElementById('roleplay-scenario-subtitle'),
  roleplayTurnBadge: document.getElementById('roleplay-turn-badge'),
  roleplayChatBox: document.getElementById('roleplay-chat-box'),
  roleplayForm: document.getElementById('roleplay-form'),
  roleplayHintBox: document.getElementById('roleplay-hint-box'),
  roleplayInput: document.getElementById('roleplay-input'),
  roleplaySendBtn: document.getElementById('roleplay-send-btn'),

  // Exams
  startExamBtn: document.getElementById('start-exam-btn'),
  examContainer: document.getElementById('exam-container'),

  // ¿Cómo se dice?
  howToSayForm: document.getElementById('howtosay-form'),
  howToSayInput: document.getElementById('howtosay-input'),
  howToSaySubmitBtn: document.getElementById('howtosay-submit-btn'),
  howToSayResults: document.getElementById('howtosay-results'),

  // Música y TV
  refreshSongBtn: document.getElementById('refresh-song-btn'),
  refreshVideoBtn: document.getElementById('refresh-video-btn'),
  recommendSeriesBtn: document.getElementById('recommend-series-btn'),
  mediaContainer: document.getElementById('media-container'),

  // Lectura
  generateReadingBtn: document.getElementById('generate-reading-btn'),
  readingListContainer: document.getElementById('reading-list-container'),
  readingContainer: document.getElementById('reading-container'),

  // Géneros favoritos (Configuración)
  genresChipsContainer: document.getElementById('genres-chips-container'),
  customGenresInput: document.getElementById('custom-genres-input'),

  // Diccionario flotante
  dictTooltip: document.getElementById('dict-tooltip'),

  // Monólogo
  newMonologueBtn: document.getElementById('new-monologue-btn'),
  monologuePromptBox: document.getElementById('monologue-prompt-box'),
  monologueForm: document.getElementById('monologue-form'),
  monologueTextarea: document.getElementById('monologue-textarea'),
  monologueWordCount: document.getElementById('monologue-word-count'),
  gradeMonologueBtn: document.getElementById('grade-monologue-btn'),
  monologueResultBox: document.getElementById('monologue-result-box'),

  // Review direction
  reviewDirectionButtons: document.querySelectorAll('[data-review-dir]'),

  // Progress (Review + Library)
  subtabReviewBtn: document.getElementById('subtab-review-btn'),
  subtabLibraryBtn: document.getElementById('subtab-library-btn'),
  progressReviewPanel: document.getElementById('progress-review-panel'),
  progressLibraryPanel: document.getElementById('progress-library-panel'),
  reviewContainer: document.getElementById('review-container'),
  librarySearchInput: document.getElementById('library-search'),
  libraryFilterSelect: document.getElementById('library-filter'),
  libraryList: document.getElementById('library-list'),

  // Profile & Settings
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
  state.selectedTenses = {};
  state.reviewIndex = 0;
  state.reviewRevealed = false;
  state.howToSayHistory = [];
}

function renderConfigBanner() {
  const missing = [];
  if (!isFirebaseConfigured()) missing.push('Firebase');
  if (!isGasConfigured()) missing.push('Google Apps Script');
  if (missing.length > 0) {
    el.configWarning.textContent = `Configuración pendiente: ${missing.join(' y ')} en js/firebase-config.js.`;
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
    const email = el.authEmail.value.trim();
    const password = el.authPassword.value;
    setButtonLoading(el.authSubmitBtn, true, state.authMode === 'login' ? 'Ingresando...' : 'Creando cuenta...');
    try {
      if (state.authMode === 'login') {
        await loginUser(email, password);
      } else {
        await registerUser(email, password);
        showToast('Cuenta creada. Completa tu perfil para comenzar.', 'success');
      }
      el.authForm.reset();
    } catch (error) {
      el.authError.textContent = error.message;
      el.authError.classList.remove('hidden');
    } finally {
      setButtonLoading(el.authSubmitBtn, false, state.authMode === 'login' ? 'Iniciar sesión' : 'Crear cuenta');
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
    applySidebarTheme(current === 'dark' ? 'light' : 'dark');
  });

  el.navButtons.forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tabTarget));
  });

  el.goProfileFromBannerBtn.addEventListener('click', () => switchTab('profile'));

  // Lecciones
  el.generateBtn.addEventListener('click', handleGenerateLesson);
  el.toggleStudyModeBtn.addEventListener('click', () => {
    state.studyMode = state.studyMode === 'anki' ? 'list' : 'anki';
    renderLessonsSection();
  });

  // Roleplay
  el.startRoleplayBtn.addEventListener('click', handleStartRoleplay);
  el.roleplayForm.addEventListener('submit', handleRoleplayReply);

  // Exámenes
  el.startExamBtn.addEventListener('click', handleStartExam);

  // ¿Cómo se dice?
  el.howToSayForm.addEventListener('submit', handleHowToSaySubmit);

  // Música y TV
  el.refreshSongBtn?.addEventListener('click', handleRefreshSong);
  el.refreshVideoBtn?.addEventListener('click', handleRefreshVideo);
  el.recommendSeriesBtn?.addEventListener('click', handleRecommendSeries);

  // Lectura
  el.generateReadingBtn?.addEventListener('click', handleGenerateReading);

  // Géneros personalizados
  el.customGenresInput?.addEventListener('input', () => {
    state.customGenresText = el.customGenresInput.value;
    saveFavoriteGenres();
  });

  // Inicializar diccionario flotante global
  initDictionaryTooltip();

  // Monólogo
  el.newMonologueBtn?.addEventListener('click', handleNewMonologuePrompt);
  el.monologueForm?.addEventListener('submit', handleGradeMonologue);
  el.monologueTextarea?.addEventListener('input', () => {
    const words = el.monologueTextarea.value.trim().split(/\s+/).filter(Boolean).length;
    if (el.monologueWordCount) el.monologueWordCount.textContent = `${words} palabras`;
  });

  // Dirección de tarjetas de Repaso (Mixto / ES->EN / EN->ES)
  el.reviewDirectionButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.reviewDirection = btn.dataset.reviewDir;
      localStorage.setItem('vocab_review_dir', state.reviewDirection);
      state.reviewRevealed = false;
      renderReviewDirectionButtons();
      renderReviewSection();
    });
  });
  renderReviewDirectionButtons();

  // Progreso subtabs
  el.subtabReviewBtn.addEventListener('click', () => switchProgressSubtab('review'));
  el.subtabLibraryBtn.addEventListener('click', () => switchProgressSubtab('library'));

  el.librarySearchInput.addEventListener('input', (e) => {
    state.librarySearch = e.target.value.trim().toLowerCase();
    renderLibrary();
  });
  el.libraryFilterSelect.addEventListener('change', (e) => {
    state.libraryFilter = e.target.value;
    renderLibrary();
  });

  // Perfil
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
    showToast('Plantilla cargada. Pulsa "Guardar perfil".', 'info');
  });

  // Configuración de voz
  el.voiceSelect?.addEventListener('change', (e) => {
    state.preferredVoiceName = e.target.value;
    localStorage.setItem('vocab_voice_name', state.preferredVoiceName);
  });
  if (el.voiceRate) {
    el.voiceRate.value = String(state.preferredVoiceRate);
    el.voiceRate.addEventListener('change', (e) => {
      state.preferredVoiceRate = Number(e.target.value) || 0.82;
      localStorage.setItem('vocab_voice_rate', String(state.preferredVoiceRate));
    });
  }
  el.testVoiceBtn?.addEventListener('click', () => {
    speakEnglish('Hello! Yesterday I checked the engine and today I am learning new sentences.', el.testVoiceBtn);
  });

  // Delegación global: Audio + Descubrir traducción + Selector interactivo de tiempos verbales
  document.addEventListener('click', (e) => {
    const revealTransBtn = e.target.closest('[data-toggle-translation]');
    if (revealTransBtn) {
      const targetId = revealTransBtn.dataset.toggleTranslation;
      const targetEl = document.getElementById(targetId);
      if (targetEl) {
        const isHidden = targetEl.classList.toggle('hidden');
        revealTransBtn.textContent = isHidden ? '👁️ Descubrir traducción' : '🙈 Ocultar traducción';
      }
      return;
    }

    const tenseBtn = e.target.closest('[data-select-tense]');
    if (tenseBtn) {
      const wordId = tenseBtn.dataset.wordId;
      const tense = tenseBtn.dataset.selectTense; // 'base' | 'past' | 'participle'
      const formWord = tenseBtn.dataset.formWord || '';
      if (wordId && tense) {
        state.selectedTenses[wordId] = tense;
        if (formWord) {
          speakEnglish(formWord, tenseBtn);
        }
        renderLessonsSection();
        renderReviewSection();
      }
      return;
    }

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
    el.authSubtitle.textContent = 'Accede a tus lecciones diarias personalizadas.';
    el.authSubmitBtn.textContent = 'Iniciar sesión';
    el.authToggleBtn.textContent = '¿Primera vez? Crear cuenta';
  } else {
    el.authTitle.textContent = 'Crear cuenta';
    el.authSubtitle.textContent = 'Regístrate con uno de los correos autorizados.';
    el.authSubmitBtn.textContent = 'Crear cuenta';
    el.authToggleBtn.textContent = '¿Ya tienes cuenta? Inicia sesión';
  }
}

// --- Carga de datos ---
async function loadUserData() {
  try {
    const uid = state.user.uid;
    const [profile, allWords, dueWords, readingsDoc, mediaDoc, prefsDoc, lessonMetaDoc, extraDoc] =
      await Promise.all([
        getUserProfile(uid),
        getAllVocabulary(uid),
        getDueVocabulary(uid),
        getUserAppData(uid, 'readings'),
        getUserAppData(uid, 'media'),
        getUserAppData(uid, 'preferences'),
        getUserAppData(uid, 'lessonMeta'),
        getUserAppData(uid, 'extraLessons'),
      ]);

    state.profile = profile || { ...DEFAULT_PROFILE };
    state.allWords = allWords;
    state.dueWords = dueWords;
    state.reviewIndex = 0;
    state.reviewRevealed = false;

    // Restaurar datos sincronizados desde Firestore (Celular <-> PC)
    hydrateSyncedAppData({ readingsDoc, mediaDoc, prefsDoc, lessonMetaDoc, extraDoc });

    // Reconstruir automáticamente la lección de HOY y nutrir diccionario local
    restoreTodayLessonFromAllWords();
    syncUserVocabularyToDictionary();

    renderHeader();
    renderStats();
    populateProfileForm();
    renderGenresChips();
    renderLessonsSection();
    renderReadingSection();
    renderMediaSection();
    renderReviewSection();
    renderLibrary();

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
  if (!el.tabPanels[tabName]) return;
  state.activeTab = tabName;

  Object.entries(el.tabPanels).forEach(([key, panel]) => {
    panel.classList.toggle('hidden', key !== tabName);
  });

  el.navButtons.forEach((btn) => {
    if (btn.classList.contains('nav-btn')) {
      btn.classList.toggle('active', btn.dataset.tabTarget === tabName);
    }
  });
}

function switchProgressSubtab(sub) {
  state.progressSubtab = sub;
  const isReview = sub === 'review';
  el.progressReviewPanel.classList.toggle('hidden', !isReview);
  el.progressLibraryPanel.classList.toggle('hidden', isReview);

  el.subtabReviewBtn.className = isReview
    ? 'px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white transition'
    : 'px-3.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 transition';
  el.subtabLibraryBtn.className = !isReview
    ? 'px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white transition'
    : 'px-3.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 transition';
}

function initSidebarTheme() {
  applySidebarTheme(localStorage.getItem('vocab_sidebar_theme') || 'dark');
}

function applySidebarTheme(theme) {
  document.documentElement.setAttribute('data-sidebar-theme', theme);
  localStorage.setItem('vocab_sidebar_theme', theme);
  if (el.themeToggleLabel && el.themeToggleIcon) {
    el.themeToggleLabel.textContent = theme === 'dark' ? 'Cambiar a menú claro' : 'Cambiar a menú oscuro';
    el.themeToggleIcon.textContent = theme === 'dark' ? '☀️' : '🌙';
  }
}

function renderHeader() {
  const displayName = state.profile?.name || state.user?.email?.split('@')[0] || 'Usuario';
  const level = state.profile?.englishLevel || 'A1';
  const levelLabelMap = { A1: 'Principiante A1', A2: 'Básico A2', B1: 'Intermedio B1' };

  el.headerUserName.textContent = displayName;
  el.headerUserLevel.textContent = `Nivel ${level}`;
  if (el.sidebarAvatar) el.sidebarAvatar.textContent = displayName.charAt(0).toUpperCase();
  if (el.greetingTitle) el.greetingTitle.textContent = `¡Hola, ${displayName}! 👋`;
  if (el.greetingLevelPill) el.greetingLevelPill.textContent = levelLabelMap[level] || `Nivel ${level}`;
}

function renderStats() {
  const total = state.allWords.length;
  const due = state.dueWords.length;
  const mastered = state.allWords.filter((w) => (w.sm2?.interval || 0) >= 21).length;
  const upToDate = total > 0 ? Math.max(0, total - due) : 0;
  const pct = total > 0 ? Math.round((upToDate / total) * 100) : 0;

  el.statTotal.textContent = String(total);
  el.statDue.textContent = String(due);
  el.statMastered.textContent = String(mastered);

  if (el.progressRingArc && el.progressRingPct) {
    const circumference = 251.2;
    el.progressRingArc.style.strokeDashoffset = String(circumference - (pct / 100) * circumference);
    el.progressRingPct.textContent = `${pct}%`;
  }
  if (el.progressRingCaption) {
    const level = state.profile?.englishLevel || 'A1';
    el.progressRingCaption.textContent =
      total === 0
        ? `Nivel actual: ${level} · Genera tu primera lección`
        : due === 0
          ? `Nivel actual: ${level} · ¡Al día con tu repaso!`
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

// --- Persistencia de la Lección de Hoy al recargar la página ---
function getTodayStudyStorageKey() {
  if (!state.user) return '';
  return `vocab_study_state_${state.user.uid}_${getLocalDateString()}`;
}

function saveTodayStudyProgress() {
  const key = getTodayStudyStorageKey();
  if (!key) return;
  localStorage.setItem(
    key,
    JSON.stringify({
      studyIndex: state.studyIndex,
      studyCompleted: state.studyCompleted,
      studyMode: state.studyMode,
    })
  );
}

function restoreTodayLessonFromAllWords() {
  const todayStr = getLocalDateString();
  const todayItems = state.allWords.filter((item) => {
    const raw = item.createdAt;
    if (!raw) return false;
    const dateObj = typeof raw.toDate === 'function' ? raw.toDate() : new Date(raw);
    if (Number.isNaN(dateObj.getTime())) return false;
    return getLocalDateString(dateObj) === todayStr;
  });

  // Mantener orden de creación (antiguo -> nuevo) para que coincida con la sesión original
  todayItems.reverse();

  state.todayGenerated = todayItems.filter((it) => it.type !== 'expression');
  state.todaySentences = todayItems.filter((it) => it.type === 'expression');

  const key = getTodayStudyStorageKey();
  const deckLen = state.todayGenerated.length + state.todaySentences.length;
  if (key && deckLen > 0) {
    try {
      const saved = JSON.parse(localStorage.getItem(key) || 'null');
      if (saved) {
        state.studyIndex = Math.min(Math.max(0, Number(saved.studyIndex) || 0), deckLen - 1);
        state.studyCompleted = Boolean(saved.studyCompleted);
        state.studyMode = saved.studyMode === 'list' ? 'list' : 'anki';
        return;
      }
    } catch {
      // ignorar JSON corrupto en localStorage
    }
  }

  state.studyIndex = 0;
  state.studyCompleted = false;
}

// --- LECCIONES (Vocabulario 3 tiempos + 5 Oraciones cotidianas + Anki 1 a 1) ---
function getTodayStudyDeck() {
  return [...state.todayGenerated, ...state.todaySentences];
}

function getCurrentLessonContextItems() {
  const todayDeck = getTodayStudyDeck();
  if (todayDeck.length > 0) return todayDeck;
  return state.allWords.slice(0, 12);
}

function renderLessonsSection() {
  const goal = state.profile?.dailyGoal || DEFAULT_PROFILE.dailyGoal;
  const totalGoal =
    Number(goal.irregularVerbs || 0) + Number(goal.regularVerbs || 0) + Number(goal.nouns || 0);

  el.dailyGoalSummary.textContent = `${goal.irregularVerbs} irregulares · ${goal.regularVerbs} regulares · ${goal.nouns} sustantivos (${totalGoal} palabras) + 5 oraciones cotidianas`;

  const isProfileComplete =
    Boolean(state.profile?.name) &&
    Array.isArray(state.profile?.professions) &&
    state.profile.professions.length > 0;
  el.profileIncompleteBanner.classList.toggle('hidden', isProfileComplete);

  const deck = getTodayStudyDeck();

  // Renderizar consejos de gramática y lecciones extra siempre que existan
  renderGrammarTipsAndExtraLessons();

  if (deck.length === 0) {
    el.todayStudyBar.classList.add('hidden');
    el.todayListWrapper.classList.add('hidden');
    el.todayAnkiContainer.innerHTML = `
      <div class="rounded-2xl border border-dashed border-slate-300 bg-white/80 p-7 text-center">
        <p class="text-sm text-slate-600">
          Pulsa <strong class="text-indigo-600">Generar Lección de Hoy</strong> para recibir tu vocabulario con ejemplos en
          <strong>Presente, Pasado y Participio</strong> + <strong>5 oraciones cotidianas</strong>.
        </p>
      </div>
    `;
    return;
  }

  if (state.lessonTitle && el.dashboardLessonTitle) {
    el.dashboardLessonTitle.textContent = state.lessonTitle;
  }
  if (el.dashStatusLesson) {
    el.dashStatusLesson.textContent = state.studyCompleted ? 'Completada' : 'En progreso';
  }

  el.todayStudyBar.classList.remove('hidden');
  el.toggleStudyModeBtn.textContent =
    state.studyMode === 'anki' ? 'Ver todas en lista' : 'Volver al modo 1 a 1';

  if (state.studyMode === 'list') {
    el.todayAnkiContainer.innerHTML = '';
    el.todayListWrapper.classList.remove('hidden');
    el.todayStudyProgress.textContent = `${deck.length} tarjetas en la lección de hoy`;

    if (state.todaySentences.length > 0) {
      el.todaySentencesSection.classList.remove('hidden');
      el.todaySentencesContainer.innerHTML = state.todaySentences
        .map((item) => renderVocabCardHtml(item, true))
        .join('');
    } else {
      el.todaySentencesSection.classList.add('hidden');
    }

    if (state.todayGenerated.length > 0) {
      el.todayWordsHeading.classList.remove('hidden');
      el.todayCardsContainer.innerHTML = state.todayGenerated
        .map((word) => renderVocabCardHtml(word, true))
        .join('');
    } else {
      el.todayWordsHeading.classList.add('hidden');
    }
    return;
  }

  // Modo Anki 1 a 1
  el.todayListWrapper.classList.add('hidden');

  if (state.studyCompleted || state.studyIndex >= deck.length) {
    el.todayStudyProgress.textContent = `Completado (${deck.length} de ${deck.length})`;
    el.todayAnkiContainer.innerHTML = `
      <div class="vocab-card rounded-2xl p-7 text-center space-y-4">
        <div class="mx-auto w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center text-2xl font-bold">
          ✓
        </div>
        <div>
          <h3 class="text-lg font-bold text-slate-900">¡Lección completada!</h3>
          <p class="mt-1.5 text-sm text-slate-500">
            Ahora pon en práctica estas ${deck.length} tarjetas con el <strong>Roleplay (4 turnos)</strong> y el <strong>Examen</strong>.
          </p>
        </div>
        <div class="flex flex-wrap justify-center gap-2.5 pt-1">
          <button id="go-roleplay-after-lesson" type="button" class="btn-brand px-4 py-2.5 rounded-xl text-sm font-semibold">
            Practicar Roleplay
          </button>
          <button id="go-exam-after-lesson" type="button" class="px-4 py-2.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-sm font-semibold transition">
            Hacer Examen
          </button>
          <button id="restart-today-study-btn" type="button" class="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold transition">
            Repasar tarjetas
          </button>
        </div>
      </div>
    `;

    document.getElementById('go-roleplay-after-lesson')?.addEventListener('click', () => switchTab('roleplay'));
    document.getElementById('go-exam-after-lesson')?.addEventListener('click', () => switchTab('exams'));
    document.getElementById('restart-today-study-btn')?.addEventListener('click', () => {
      state.studyIndex = 0;
      state.studyCompleted = false;
      saveTodayStudyProgress();
      renderLessonsSection();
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
      <button id="today-prev-btn" type="button" ${state.studyIndex === 0 ? 'disabled' : ''}
        class="px-4 py-3.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-sm font-semibold transition ${state.studyIndex === 0 ? 'opacity-40 cursor-not-allowed' : ''}">
        ← Anterior
      </button>
      <button id="today-understood-btn" type="button" class="btn-brand flex-1 py-3.5 px-4 rounded-xl font-semibold text-sm">
        ${state.studyIndex + 1 === deck.length ? 'Sí, la entendí · Finalizar lección ✓' : 'Sí, la entendí → Siguiente'}
      </button>
    </div>
  `;

  document.getElementById('today-prev-btn')?.addEventListener('click', () => {
    if (state.studyIndex > 0) {
      state.studyIndex -= 1;
      saveTodayStudyProgress();
      renderLessonsSection();
    }
  });
  document.getElementById('today-understood-btn')?.addEventListener('click', () => {
    if (state.studyIndex + 1 >= deck.length) state.studyCompleted = true;
    else state.studyIndex += 1;
    saveTodayStudyProgress();
    renderLessonsSection();
  });
}

async function handleGenerateLesson() {
  if (state.isGenerating) return;

  if (!state.profile?.name || !state.profile?.professions?.length) {
    showToast('Primero completa y guarda tu perfil.', 'error');
    switchTab('profile');
    return;
  }

  state.isGenerating = true;
  setButtonLoading(el.generateBtn, true, 'Generando lección...');
  el.generateStatus.classList.remove('hidden');

  try {
    el.generateStatus.textContent = '1/3 Revisando tu historial para evitar repeticiones...';
    const excludeWords = await getExcludeWords(state.user.uid);

    el.generateStatus.textContent = '2/3 Creando vocabulario (en 3 tiempos, todos los pronombres), 5 oraciones y consejos...';
    const { lessonTitle, words, sentences, grammarTips, mediaRecommendations } =
      await requestDailyVocabulary({
        userEmail: state.user.email,
        profile: {
          name: state.profile.name,
          englishLevel: state.profile.englishLevel,
          professions: state.profile.professions,
          dailyRoutine: state.profile.dailyRoutine,
          dailyGoal: state.profile.dailyGoal,
        },
        excludeWords,
        sentenceCount: 5,
      });

    if (Array.isArray(grammarTips) && grammarTips.length > 0) {
      state.grammarTips = grammarTips;
      saveUserAppData(state.user.uid, 'lessonMeta', {
        data: { lessonTitle, grammarTips, date: getLocalDateString() },
      });
    }

    if (mediaRecommendations?.song) {
      addSongToList(mediaRecommendations.song);
    }

    el.generateStatus.textContent = '3/3 Guardando tarjetas en Firestore...';
    const [wordResult, sentenceResult] = await Promise.all([
      saveGeneratedWords(state.user.uid, words),
      saveGeneratedSentences(state.user.uid, sentences),
    ]);

    const totalSaved = wordResult.saved.length + sentenceResult.saved.length;
    if (totalSaved === 0) {
      showToast('Las palabras devueltas ya existían. Intenta generar de nuevo.', 'info');
    } else {
      state.lessonTitle = lessonTitle;
      state.todayGenerated = wordResult.saved;
      state.todaySentences = sentenceResult.saved;
      state.studyMode = 'anki';
      state.studyIndex = 0;
      state.studyCompleted = false;
      saveTodayStudyProgress();

      const [allWords, dueWords] = await Promise.all([
        getAllVocabulary(state.user.uid),
        getDueVocabulary(state.user.uid),
      ]);
      state.allWords = allWords;
      state.dueWords = dueWords;

      renderStats();
      renderLessonsSection();
      renderReviewSection();
      renderLibrary();
      showToast(
        `¡Lección lista! ${wordResult.saved.length} palabras + ${sentenceResult.saved.length} oraciones cotidianas.`,
        'success'
      );
    }
  } catch (error) {
    console.error(error);
    showToast(error.message, 'error');
  } finally {
    state.isGenerating = false;
    el.generateStatus.classList.add('hidden');
    setButtonLoading(el.generateBtn, false, 'Generar Lección de Hoy');
  }
}

/**
 * Extrae la pronunciación aproximada en español correspondiente al tiempo verbal seleccionado
 * (cuando el verbo guarda formato "base | past | participle").
 */
function getPronunciationForTense(item, activeTense) {
  const raw = String(item?.phonetic || '').trim();
  if (!raw) return '';
  if (!item?.forms || !raw.includes('|')) return raw;

  const parts = raw.split('|').map((s) => s.trim());
  const idxMap = { base: 0, past: 1, participle: 2 };
  const idx = idxMap[activeTense] ?? 0;
  return parts[idx] || parts[0] || raw;
}

/**
 * Renderiza una tarjeta de vocabulario u oración.
 * Para verbos, los botones BASE / PAST / PARTICIPLE son interactivos:
 * al tocarlos pronuncian ese tiempo y cambian el ejemplo al tiempo seleccionado.
 */
function renderVocabCardHtml(item, showSlowButton = false) {
  const meta = TYPE_META[item.type] || TYPE_META.noun;
  const wordId = item.id || item.word;
  const activeTense = state.selectedTenses[wordId] || 'base';
  const tenses = parseTenseExamples(item);
  const currentExample = item.forms ? tenses[activeTense] || tenses.base : tenses.base;
  const currentPronunciation = getPronunciationForTense(item, activeTense);

  const activeWordToSpeak = item.forms
    ? item.forms[activeTense] || item.word
    : item.word;

  const formsHtml = item.forms
    ? `
      <div class="mt-4">
        <p class="text-[11px] font-medium text-slate-400 mb-1.5">Toca un tiempo para escuchar su pronunciación y ver su ejemplo:</p>
        <div class="grid grid-cols-3 gap-2">
          ${['base', 'past', 'participle']
            .map((tKey) => {
              const isSelected = activeTense === tKey;
              const formVal = item.forms[tKey] || '-';
              const btnClass = isSelected
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-md shadow-indigo-500/25'
                : 'bg-slate-50 hover:bg-indigo-50 text-slate-800 border-slate-200';
              const subClass = isSelected ? 'text-indigo-100' : 'text-slate-400';
              return `
                <button
                  type="button"
                  data-select-tense="${tKey}"
                  data-word-id="${escapeAttr(wordId)}"
                  data-form-word="${escapeAttr(formVal)}"
                  class="p-2.5 rounded-xl border text-center transition cursor-pointer ${btnClass}"
                >
                  <span class="block text-[10px] uppercase tracking-wider font-semibold ${subClass}">${tKey}</span>
                  <span class="block text-sm font-bold mt-0.5">🔊 ${escapeHtml(formVal)}</span>
                </button>
              `;
            })
            .join('')}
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
          <h3 class="mt-2.5 text-2xl font-extrabold tracking-tight text-slate-900">${escapeHtml(activeWordToSpeak)}</h3>
          ${
            currentPronunciation
              ? `<p class="mt-1 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-100 text-xs font-semibold text-indigo-700"><span>🗣️ Suena como:</span> <span class="font-mono text-indigo-900">${escapeHtml(currentPronunciation)}</span></p>`
              : ''
          }
        </div>
        <div class="flex items-center gap-2 shrink-0">
          ${
            showSlowButton
              ? `
                <button type="button" data-speak-slow="${escapeAttr(activeWordToSpeak)}" title="Escuchar lento"
                  class="px-2.5 h-11 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 text-xs font-semibold transition">
                  🐢 Lento
                </button>
              `
              : ''
          }
          <button type="button" data-speak="${escapeAttr(activeWordToSpeak)}" aria-label="Escuchar pronunciación"
            class="w-11 h-11 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-600 flex items-center justify-center transition">
            ${speakerIconSvg()}
          </button>
        </div>
      </div>

      <p class="mt-3 text-base font-bold text-emerald-600">${escapeHtml(item.translation)}</p>
      ${formsHtml}

      <div class="mt-4 pt-3.5 border-t border-slate-100">
        ${
          item.forms
            ? `<span class="inline-block mb-1.5 text-[11px] font-bold uppercase tracking-wider text-indigo-600">Ejemplo en ${TENSE_LABELS[activeTense]}</span>`
            : ''
        }
        <div class="flex items-start justify-between gap-2">
          <p class="text-sm font-semibold text-slate-800 leading-relaxed">"${wrapEnglishWords(currentExample.en)}"</p>
          <div class="flex items-center gap-1.5 shrink-0">
            <button type="button" data-speak-slow="${escapeAttr(currentExample.en)}" title="Escuchar ejemplo lento"
              class="px-2 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-[11px] font-semibold transition">
              🐢
            </button>
            <button type="button" data-speak="${escapeAttr(currentExample.en)}" aria-label="Escuchar ejemplo"
              class="w-8 h-8 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-600 flex items-center justify-center transition">
              ${speakerIconSvg('w-4 h-4')}
            </button>
          </div>
        </div>
        <div class="mt-2">
          <button type="button" data-toggle-translation="ex-es-${escapeAttr(wordId)}-${activeTense}"
            class="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700">
            👁️ Descubrir traducción
          </button>
          <p id="ex-es-${escapeAttr(wordId)}-${activeTense}" class="hidden mt-1 text-xs text-slate-500">${escapeHtml(currentExample.es)}</p>
        </div>
      </div>
    </article>
  `;
}

// --- ROLEPLAY (4 turnos IA + 4 turnos usuario) ---
async function handleStartRoleplay() {
  if (state.roleplay.loading) return;
  const lessonItems = getCurrentLessonContextItems();
  const lessonWords = lessonItems.map((it) => it.word);

  state.roleplay = {
    active: true,
    loading: true,
    scenarioTitle: 'Preparando escenario...',
    userTurnNumber: 0,
    history: [],
    suggestedReplyEn: '',
    isFinished: false,
    finalScore: null,
    finalFeedbackEs: '',
  };

  setButtonLoading(el.startRoleplayBtn, true, 'Iniciando...');
  renderRoleplay();

  try {
    const res = await requestRoleplayTurn({
      userEmail: state.user.email,
      profile: state.profile || DEFAULT_PROFILE,
      lessonWords,
      history: [],
      userTurnNumber: 0,
    });

    state.roleplay.scenarioTitle = res.scenarioTitle || 'Conversación diaria';
    state.roleplay.history.push({
      role: 'ai',
      text: res.aiMessageEn,
      translation: res.aiMessageEs,
      turnLabel: 'IA · 1/4',
    });
    state.roleplay.suggestedReplyEn = res.suggestedReplyEn || '';
  } catch (error) {
    showToast(error.message, 'error');
    state.roleplay.active = false;
  } finally {
    state.roleplay.loading = false;
    setButtonLoading(el.startRoleplayBtn, false, 'Nuevo Roleplay');
    renderRoleplay();
  }
}

async function handleRoleplayReply(e) {
  e.preventDefault();
  if (state.roleplay.loading || state.roleplay.isFinished) return;

  const userText = el.roleplayInput.value.trim();
  if (!userText) return;

  const nextUserTurn = state.roleplay.userTurnNumber + 1;
  state.roleplay.userTurnNumber = nextUserTurn;
  state.roleplay.history.push({
    role: 'user',
    text: userText,
    turnLabel: `Tú · ${nextUserTurn}/4`,
  });
  el.roleplayInput.value = '';
  state.roleplay.loading = true;
  setButtonLoading(el.roleplaySendBtn, true, '...');
  renderRoleplay();

  try {
    const lessonWords = getCurrentLessonContextItems().map((it) => it.word);
    const res = await requestRoleplayTurn({
      userEmail: state.user.email,
      profile: state.profile || DEFAULT_PROFILE,
      lessonWords,
      history: state.roleplay.history.map((m) => ({ role: m.role, text: m.text })),
      userTurnNumber: nextUserTurn,
    });

    if (res.isFinished || nextUserTurn >= 4) {
      state.roleplay.isFinished = true;
      state.roleplay.finalScore = res.finalScore ?? 90;
      state.roleplay.finalFeedbackEs = res.finalFeedbackEs || res.aiMessageEs || '¡Excelente práctica!';
      if (res.aiMessageEn) {
        state.roleplay.history.push({
          role: 'ai',
          text: res.aiMessageEn,
          translation: res.aiMessageEs,
          correction: res.correctionEs,
          turnLabel: 'IA · Cierre',
        });
      }
    } else {
      state.roleplay.history.push({
        role: 'ai',
        text: res.aiMessageEn,
        translation: res.aiMessageEs,
        correction: res.correctionEs,
        turnLabel: `IA · ${nextUserTurn + 1}/4`,
      });
      state.roleplay.suggestedReplyEn = res.suggestedReplyEn || '';
    }

    // Si hubo errores en el Roleplay, convertirlos automáticamente en Lección Extra + Tarjetas SM-2
    if (Array.isArray(res.mistakes) && res.mistakes.length > 0) {
      await convertMistakesToExtraLessonAndCards('Roleplay', state.roleplay.scenarioTitle, res.mistakes);
    }
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    state.roleplay.loading = false;
    setButtonLoading(el.roleplaySendBtn, false, 'Enviar');
    renderRoleplay();
  }
}

function renderRoleplay() {
  const rp = state.roleplay;
  if (!rp.active) return;

  el.roleplayScenarioSubtitle.textContent = rp.scenarioTitle || 'Conversación de práctica';
  el.roleplayTurnBadge.textContent = `Tus turnos: ${rp.userTurnNumber} / 4`;
  el.roleplayTurnBadge.classList.remove('hidden');

  const bubblesHtml = rp.history
    .map((m, idx) => {
      if (m.role === 'ai') {
        const transId = `rp-trans-${idx}`;
        return `
          <div class="flex flex-col items-start gap-1 max-w-[90%]">
            <span class="text-[11px] font-bold text-indigo-600 px-1">${escapeHtml(m.turnLabel || 'IA')}</span>
            <div class="rounded-2xl rounded-tl-sm bg-indigo-50 border border-indigo-100 p-3.5 space-y-1.5">
              <div class="flex items-start justify-between gap-2">
                <p class="text-sm font-semibold text-slate-900">${wrapEnglishWords(m.text)}</p>
                <button type="button" data-speak="${escapeAttr(m.text)}" class="shrink-0 w-8 h-8 rounded-lg bg-white border border-indigo-200 text-indigo-600 flex items-center justify-center">
                  ${speakerIconSvg('w-4 h-4')}
                </button>
              </div>
              ${
                m.translation
                  ? `<div><button type="button" data-toggle-translation="${transId}" class="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700">👁️ Descubrir traducción</button><p id="${transId}" class="hidden mt-1 text-xs text-slate-500">${escapeHtml(m.translation)}</p></div>`
                  : ''
              }
              ${m.correction ? `<p class="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 mt-1">💡 ${escapeHtml(m.correction)}</p>` : ''}
            </div>
          </div>
        `;
      }
      return `
        <div class="flex flex-col items-end gap-1 ml-auto max-w-[88%]">
          <span class="text-[11px] font-bold text-slate-500 px-1">${escapeHtml(m.turnLabel || 'Tú')}</span>
          <div class="rounded-2xl rounded-tr-sm bg-indigo-600 text-white px-4 py-2.5 text-sm font-medium">
            ${escapeHtml(m.text)}
          </div>
        </div>
      `;
    })
    .join('');

  const loadingHtml = rp.loading
    ? `<p class="text-xs font-semibold text-indigo-600 animate-pulse">La IA está respondiendo...</p>`
    : '';

  const finishHtml = rp.isFinished
    ? `
      <div class="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 space-y-2 mt-4">
        <div class="flex items-center justify-between">
          <h4 class="text-sm font-bold text-emerald-800">🎉 ¡Roleplay completado (4/4)!</h4>
          <span class="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-emerald-600 text-white">${rp.finalScore}/100</span>
        </div>
        <p class="text-xs text-emerald-900 leading-relaxed">${escapeHtml(rp.finalFeedbackEs)}</p>
      </div>
    `
    : '';

  el.roleplayChatBox.innerHTML = bubblesHtml + loadingHtml + finishHtml;

  if (rp.isFinished) {
    el.roleplayForm.classList.add('hidden');
  } else {
    el.roleplayForm.classList.remove('hidden');
    if (rp.suggestedReplyEn) {
      el.roleplayHintBox.innerHTML = `<strong>Sugerencia si necesitas ayuda:</strong> "${escapeHtml(rp.suggestedReplyEn)}"`;
      el.roleplayHintBox.classList.remove('hidden');
    } else {
      el.roleplayHintBox.classList.add('hidden');
    }
  }
}

// --- EXÁMENES ---
async function handleStartExam() {
  if (state.exam.loading) return;
  const lessonItems = getCurrentLessonContextItems();
  if (lessonItems.length === 0) {
    showToast('Genera primero al menos una lección para crear tu examen.', 'info');
    switchTab('lessons');
    return;
  }

  state.exam = { loading: true, title: '', questions: [], answers: {}, submitted: false };
  setButtonLoading(el.startExamBtn, true, 'Creando examen...');
  el.examContainer.innerHTML = `<div class="vocab-card rounded-2xl p-6 text-center text-sm text-indigo-600 animate-pulse">Preparando 5 preguntas personalizadas...</div>`;

  try {
    const exam = await requestLessonExam({
      userEmail: state.user.email,
      profile: state.profile || DEFAULT_PROFILE,
      lessonItems: lessonItems.map((it) => ({
        word: it.word,
        forms: it.forms || null,
        translation: it.translation,
      })),
    });

    state.exam.title = exam.examTitle || 'Examen de la lección';
    state.exam.questions = exam.questions || [];
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    state.exam.loading = false;
    setButtonLoading(el.startExamBtn, false, 'Nuevo Examen');
    renderExam();
  }
}

function renderExam() {
  const ex = state.exam;
  if (!ex.questions.length) return;

  let scoreHtml = '';
  if (ex.submitted) {
    const correctCount = ex.questions.reduce(
      (acc, q, idx) => acc + (ex.answers[idx] === q.correctIndex ? 1 : 0),
      0
    );
    const pct = Math.round((correctCount / ex.questions.length) * 100);
    scoreHtml = `
      <div class="vocab-card rounded-2xl p-5 bg-indigo-50 border-indigo-200 flex items-center justify-between">
        <div>
          <h3 class="text-base font-extrabold text-indigo-900">Resultado: ${correctCount} de ${ex.questions.length}</h3>
          <p class="text-xs text-indigo-700">${pct >= 80 ? '¡Excelente dominio de esta lección!' : 'Revisa las explicaciones abajo y repasa las tarjetas.'}</p>
        </div>
        <span class="text-2xl font-extrabold text-indigo-600">${pct}%</span>
      </div>
    `;
  }

  const questionsHtml = ex.questions
    .map((q, qIdx) => {
      const chosen = ex.answers[qIdx];
      return `
        <div class="vocab-card rounded-2xl p-5 space-y-3">
          <div class="flex items-start justify-between gap-2">
            <p class="text-sm font-bold text-slate-900">${qIdx + 1}. ${escapeHtml(q.questionEs)}</p>
            ${
              q.audioText
                ? `<button type="button" data-speak="${escapeAttr(q.audioText)}" class="shrink-0 px-3 py-1.5 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-semibold">🔊 Escuchar</button>`
                : ''
            }
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            ${(q.options || [])
              .map((opt, oIdx) => {
                let cls = 'bg-slate-50 hover:bg-indigo-50 border-slate-200 text-slate-800';
                if (ex.submitted) {
                  if (oIdx === q.correctIndex) cls = 'bg-emerald-50 border-emerald-400 text-emerald-800 font-bold';
                  else if (chosen === oIdx) cls = 'bg-rose-50 border-rose-400 text-rose-800';
                } else if (chosen === oIdx) {
                  cls = 'bg-indigo-600 border-indigo-600 text-white font-semibold';
                }
                return `
                  <button type="button" data-exam-q="${qIdx}" data-exam-opt="${oIdx}" ${ex.submitted ? 'disabled' : ''}
                    class="text-left px-3.5 py-2.5 rounded-xl border text-sm transition ${cls}">
                    ${escapeHtml(opt)}
                  </button>
                `;
              })
              .join('')}
          </div>
          ${
            ex.submitted
              ? `<p class="text-xs text-slate-600 bg-slate-50 rounded-xl px-3 py-2 border border-slate-200">💡 ${escapeHtml(q.explanationEs)}</p>`
              : ''
          }
        </div>
      `;
    })
    .join('');

  const submitBtnHtml = !ex.submitted
    ? `<button id="submit-exam-btn" type="button" class="btn-brand w-full py-3.5 rounded-xl font-semibold text-sm">Calificar Examen</button>`
    : '';

  el.examContainer.innerHTML = scoreHtml + questionsHtml + submitBtnHtml;

  el.examContainer.querySelectorAll('[data-exam-q]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.exam.answers[Number(btn.dataset.examQ)] = Number(btn.dataset.examOpt);
      renderExam();
    });
  });

  document.getElementById('submit-exam-btn')?.addEventListener('click', () => {
    if (Object.keys(state.exam.answers).length < state.exam.questions.length) {
      showToast('Responde todas las preguntas antes de calificar.', 'info');
      return;
    }
    state.exam.submitted = true;
    renderExam();
  });
}

// --- ¿CÓMO SE DICE? ---
async function handleHowToSaySubmit(e) {
  e.preventDefault();
  const queryEs = el.howToSayInput.value.trim();
  if (!queryEs) return;

  setButtonLoading(el.howToSaySubmitBtn, true, 'Buscando forma natural...');
  try {
    const answer = await requestHowToSay({
      userEmail: state.user.email,
      profile: state.profile || DEFAULT_PROFILE,
      queryEs,
    });

    state.howToSayHistory.unshift({
      id: String(Date.now()),
      queryEs,
      answer,
      saved: false,
    });
    el.howToSayInput.value = '';
    renderHowToSay();
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    setButtonLoading(el.howToSaySubmitBtn, false, 'Preguntar cómo se dice');
  }
}

function renderHowToSay() {
  el.howToSayResults.innerHTML = state.howToSayHistory
    .map((entry, idx) => {
      const a = entry.answer;
      return `
        <article class="vocab-card rounded-2xl p-5 space-y-3">
          <p class="text-xs font-semibold text-slate-400">Preguntaste: "${escapeHtml(entry.queryEs)}"</p>
          <div class="flex items-start justify-between gap-3">
            <div>
              <span class="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                Forma más natural
              </span>
              <h3 class="mt-2 text-xl font-extrabold text-slate-900">${escapeHtml(a.naturalEn)}</h3>
              ${
                a.phonetic
                  ? `<p class="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-100 text-xs font-semibold text-indigo-700"><span>🗣️ Suena como:</span> <span class="font-mono text-indigo-900">${escapeHtml(a.phonetic)}</span></p>`
                  : ''
              }
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <button type="button" data-speak-slow="${escapeAttr(a.naturalEn)}" class="px-2.5 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-xs font-semibold text-slate-700">🐢</button>
              <button type="button" data-speak="${escapeAttr(a.naturalEn)}" class="w-10 h-10 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-600 flex items-center justify-center">
                ${speakerIconSvg()}
              </button>
            </div>
          </div>

          ${
            a.pronunciationTipEs
              ? `<p class="text-xs text-indigo-900 bg-indigo-50/70 border border-indigo-100 rounded-xl px-3 py-2">🎙️ <strong>Consejo de pronunciación:</strong> ${escapeHtml(a.pronunciationTipEs)}</p>`
              : ''
          }

          <p class="text-xs text-slate-600 leading-relaxed">${escapeHtml(a.explanationEs)}</p>

          ${
            a.alternativeEn
              ? `
                <div class="rounded-xl bg-slate-50 border border-slate-200 p-3 flex items-center justify-between gap-2">
                  <div>
                    <span class="block text-[11px] font-semibold text-slate-500">${escapeHtml(a.alternativeNoteEs || 'Alternativa')}</span>
                    <span class="text-sm font-bold text-slate-800">${escapeHtml(a.alternativeEn)}</span>
                  </div>
                  <button type="button" data-speak="${escapeAttr(a.alternativeEn)}" class="w-8 h-8 rounded-lg bg-white border border-slate-200 text-indigo-600 flex items-center justify-center shrink-0">
                    ${speakerIconSvg('w-4 h-4')}
                  </button>
                </div>
              `
              : ''
          }

          <div class="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
            <p class="text-xs text-slate-500">"${escapeHtml(a.exampleDialogueEn)}" — ${escapeHtml(a.exampleDialogueEs)}</p>
            <button type="button" data-save-hts="${idx}" ${entry.saved ? 'disabled' : ''}
              class="shrink-0 px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                entry.saved
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-indigo-600 hover:bg-indigo-700 text-white'
              }">
              ${entry.saved ? 'Guardada ✓' : '+ Guardar en SM-2'}
            </button>
          </div>
        </article>
      `;
    })
    .join('');

  el.howToSayResults.querySelectorAll('[data-save-hts]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const idx = Number(btn.dataset.saveHts);
      const entry = state.howToSayHistory[idx];
      if (!entry || entry.saved) return;

      try {
        await saveGeneratedSentences(state.user.uid, [
          {
            english: entry.answer.naturalEn,
            spanish: entry.queryEs,
            phonetic: entry.answer.phonetic,
            situation: '¿Cómo se dice?',
            exampleContext: entry.answer.exampleDialogueEn || entry.answer.naturalEn,
            exampleTranslation: entry.answer.exampleDialogueEs || entry.answer.explanationEs,
          },
        ]);
        entry.saved = true;
        const [allWords, dueWords] = await Promise.all([
          getAllVocabulary(state.user.uid),
          getDueVocabulary(state.user.uid),
        ]);
        state.allWords = allWords;
        state.dueWords = dueWords;
        renderStats();
        renderReviewSection();
        renderLibrary();
        renderHowToSay();
        showToast('Frase guardada en tu biblioteca para repaso SM-2.', 'success');
      } catch (error) {
        showToast(error.message, 'error');
      }
    });
  });
}

// --- SINCRONIZACIÓN CROSS-DEVICE (CELULAR <-> PC) CON FIRESTORE ---
function hydrateSyncedAppData({ readingsDoc, mediaDoc, prefsDoc, lessonMetaDoc, extraDoc }) {
  // 1. Géneros favoritos (Firestore con respaldo localStorage)
  restoreFavoriteGenresLocal();
  if (prefsDoc?.data) {
    if (Array.isArray(prefsDoc.data.favoriteGenres)) {
      state.favoriteGenres = prefsDoc.data.favoriteGenres;
    }
    if (typeof prefsDoc.data.customGenresText === 'string') {
      state.customGenresText = prefsDoc.data.customGenresText;
    }
    if (el.customGenresInput) el.customGenresInput.value = state.customGenresText;
  }

  // 2. Lecturas (lista persistente sincronizada)
  if (Array.isArray(readingsDoc?.items)) {
    state.reading.list = readingsDoc.items;
    state.reading.selectedIndex = 0;
    for (const r of state.reading.list) {
      if (Array.isArray(r.glossary)) registerDictionaryEntries(r.glossary);
    }
  }

  // 3. Música, Videos cortos y Series (sincronizado entre celular y PC)
  restoreMediaStateLocal();
  if (mediaDoc?.data) {
    const md = mediaDoc.data;
    if (Array.isArray(md.songsList)) state.songsList = md.songsList;
    if (Array.isArray(md.shortVideosList)) state.shortVideosList = md.shortVideosList;
    if (md.activeSeries !== undefined) state.activeSeries = md.activeSeries;
    if (Array.isArray(md.completedSeries)) state.completedSeries = md.completedSeries;
  }

  // 4. Consejos de gramática de la lección
  if (lessonMetaDoc?.data) {
    if (Array.isArray(lessonMetaDoc.data.grammarTips)) {
      state.grammarTips = lessonMetaDoc.data.grammarTips;
    }
    if (lessonMetaDoc.data.lessonTitle) {
      state.lessonTitle = lessonMetaDoc.data.lessonTitle;
    }
  }

  // 5. Lecciones Extra generadas por errores en Monólogo y Roleplay
  if (Array.isArray(extraDoc?.items)) {
    state.extraLessons = extraDoc.items;
  }
}

// --- CONSEJOS DE GRAMÁTICA Y LECCIONES EXTRA POR ERRORES ---
function renderGrammarTipsAndExtraLessons() {
  if (el.lessonGrammarTips) {
    if (state.grammarTips.length === 0) {
      el.lessonGrammarTips.classList.add('hidden');
      el.lessonGrammarTips.innerHTML = '';
    } else {
      el.lessonGrammarTips.classList.remove('hidden');
      el.lessonGrammarTips.innerHTML = `
        <div class="vocab-card rounded-2xl p-5 space-y-3">
          <div class="flex items-center justify-between">
            <h3 class="text-sm font-extrabold text-slate-900">💡 Consejos de Gramática de esta Lección</h3>
            <span class="text-[11px] font-semibold text-indigo-600">Evita errores comunes</span>
          </div>
          <div class="space-y-2.5">
            ${state.grammarTips
              .map(
                (tip) => `
                <div class="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1.5">
                  <p class="text-sm font-bold text-slate-900">${escapeHtml(tip.titleEs)}</p>
                  <p class="text-xs text-slate-600 leading-relaxed">${escapeHtml(tip.ruleEs)}</p>
                  <div class="flex flex-wrap items-center gap-2 pt-1 text-xs">
                    <span class="px-2 py-0.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 line-through">❌ ${escapeHtml(tip.wrongExample)}</span>
                    <span class="text-slate-400">→</span>
                    <span class="px-2 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold">✅ ${wrapEnglishWords(tip.rightExample)}</span>
                    <button type="button" data-speak="${escapeAttr(tip.rightExample)}" class="w-6 h-6 rounded-md bg-white border border-slate-200 text-indigo-600 flex items-center justify-center">
                      ${speakerIconSvg('w-3.5 h-3.5')}
                    </button>
                  </div>
                </div>
              `
              )
              .join('')}
          </div>
        </div>
      `;
    }
  }

  if (el.extraLessonsContainer) {
    if (state.extraLessons.length === 0) {
      el.extraLessonsContainer.classList.add('hidden');
      el.extraLessonsContainer.innerHTML = '';
    } else {
      el.extraLessonsContainer.classList.remove('hidden');
      el.extraLessonsContainer.innerHTML = `
        <div class="vocab-card rounded-2xl p-5 space-y-3 border-2 border-amber-200">
          <div class="flex items-center justify-between gap-2">
            <div>
              <h3 class="text-sm font-extrabold text-slate-900">🩹 Lecciones Extra (de tus errores en Monólogo y Roleplay)</h3>
              <p class="text-[11px] text-slate-500">Cada error también se agregó como tarjeta extra a tu Repaso SM-2 para no repetirlo.</p>
            </div>
          </div>
          <div class="space-y-2.5">
            ${state.extraLessons
              .slice(0, 6)
              .map(
                (ex) => `
                <div class="rounded-xl bg-amber-50/60 border border-amber-200 p-3.5 space-y-2">
                  <div class="flex items-center justify-between text-[11px]">
                    <span class="font-bold text-amber-800">${escapeHtml(ex.source)} · ${escapeHtml(ex.topic || 'Práctica')}</span>
                    <span class="text-slate-400">${escapeHtml(ex.date || '')}</span>
                  </div>
                  ${(ex.mistakes || [])
                    .map(
                      (m) => `
                      <div class="rounded-lg bg-white border border-amber-100 p-2.5 space-y-1">
                        <div class="flex items-start justify-between gap-2">
                          <p class="text-xs">
                            <span class="line-through text-rose-600">${escapeHtml(m.original)}</span>
                            <span class="mx-1 text-slate-400">→</span>
                            <span class="font-bold text-emerald-700">${wrapEnglishWords(m.correction)}</span>
                          </p>
                          <button type="button" data-speak="${escapeAttr(m.correction)}" class="shrink-0 w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                            ${speakerIconSvg('w-3.5 h-3.5')}
                          </button>
                        </div>
                        <p class="text-[11px] text-slate-600">${escapeHtml(m.explanationEs)}</p>
                      </div>
                    `
                    )
                    .join('')}
                </div>
              `
              )
              .join('')}
          </div>
        </div>
      `;
    }
  }
}

async function convertMistakesToExtraLessonAndCards(source, topic, mistakes) {
  const cleanMistakes = (Array.isArray(mistakes) ? mistakes : [])
    .filter((m) => m && m.correction && m.original)
    .slice(0, 6);
  if (cleanMistakes.length === 0) return;

  // 1. Guardar como Lección Extra sincronizada en Firestore
  const extraEntry = {
    id: String(Date.now()),
    source,
    topic: topic || source,
    date: getLocalDateString(),
    mistakes: cleanMistakes,
  };
  state.extraLessons.unshift(extraEntry);
  state.extraLessons = state.extraLessons.slice(0, 20);
  await saveUserAppData(state.user.uid, 'extraLessons', { items: state.extraLessons });
  renderGrammarTipsAndExtraLessons();

  // 2. Convertir cada error en tarjeta extra de Repaso SM-2 en Firestore
  try {
    const cardsToSave = cleanMistakes.map((m) => ({
      english: String(m.correction).trim().slice(0, 100),
      spanish: `Corregir: "${String(m.original).trim()}"`.slice(0, 200),
      phonetic: String(m.phoneticEs || '').trim().slice(0, 100),
      situation: `Refuerzo ${source}`,
      exampleContext: String(m.correction).trim().slice(0, 500),
      exampleTranslation: String(m.explanationEs || '').trim().slice(0, 500),
    }));

    const { saved } = await saveGeneratedSentences(state.user.uid, cardsToSave);
    if (saved.length > 0) {
      const [allWords, dueWords] = await Promise.all([
        getAllVocabulary(state.user.uid),
        getDueVocabulary(state.user.uid),
      ]);
      state.allWords = allWords;
      state.dueWords = dueWords;
      renderStats();
      renderReviewSection();
      renderLibrary();
      showToast(
        `Se creó 1 lección extra y ${saved.length} tarjeta(s) SM-2 con tus correcciones de ${source}.`,
        'info'
      );
    }
  } catch (err) {
    console.warn('No se pudieron guardar tarjetas extra:', err);
  }
}

// --- GÉNEROS FAVORITOS (CONFIGURACIÓN SINCRONIZADA) ---
function getGenresStorageKey() {
  return state.user ? `vocab_genres_${state.user.uid}` : '';
}

function getAllSelectedGenres() {
  const custom = state.customGenresText
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return [...new Set([...state.favoriteGenres, ...custom])];
}

function saveFavoriteGenres() {
  const key = getGenresStorageKey();
  const payload = {
    favoriteGenres: state.favoriteGenres,
    customGenresText: state.customGenresText,
  };
  if (key) localStorage.setItem(key, JSON.stringify(payload));
  if (state.user) {
    saveUserAppData(state.user.uid, 'preferences', { data: payload });
  }
}

function restoreFavoriteGenresLocal() {
  const key = getGenresStorageKey();
  if (!key) return;
  try {
    const saved = JSON.parse(localStorage.getItem(key) || 'null');
    if (saved) {
      if (Array.isArray(saved.favoriteGenres)) state.favoriteGenres = saved.favoriteGenres;
      if (typeof saved.customGenresText === 'string') state.customGenresText = saved.customGenresText;
    }
  } catch {
    // mantener defaults
  }
  if (el.customGenresInput) el.customGenresInput.value = state.customGenresText;
}

function renderGenresChips() {
  if (!el.genresChipsContainer) return;
  el.genresChipsContainer.innerHTML = AVAILABLE_GENRES.map((g) => {
    const active = state.favoriteGenres.includes(g);
    return `
      <button type="button" data-genre-chip="${escapeAttr(g)}"
        class="px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
          active
            ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
            : 'bg-slate-50 hover:bg-indigo-50 text-slate-700 border-slate-200'
        }">
        ${active ? '✓ ' : ''}${escapeHtml(g)}
      </button>
    `;
  }).join('');

  el.genresChipsContainer.querySelectorAll('[data-genre-chip]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const g = btn.dataset.genreChip;
      if (state.favoriteGenres.includes(g)) {
        state.favoriteGenres = state.favoriteGenres.filter((x) => x !== g);
      } else {
        state.favoriteGenres.push(g);
      }
      saveFavoriteGenres();
      renderGenresChips();
    });
  });
}

// --- LECTURA CORTA (LISTA PERSISTENTE SINCRONIZADA EN FIRESTORE) ---
async function handleGenerateReading() {
  if (state.reading.loading) return;
  state.reading.loading = true;
  setButtonLoading(el.generateReadingBtn, true, 'Escribiendo historia...');
  el.readingContainer.innerHTML = `<div class="vocab-card rounded-2xl p-6 text-center text-sm text-indigo-600 animate-pulse">Creando una lectura corta según tus géneros favoritos y nivel...</div>`;

  try {
    const reading = await requestReadingStory({
      userEmail: state.user.email,
      profile: state.profile || DEFAULT_PROFILE,
      favoriteGenres: getAllSelectedGenres(),
      lessonWords: getCurrentLessonContextItems().map((it) => it.word),
    });

    const enriched = {
      ...reading,
      id: String(Date.now()),
      createdAtDate: getLocalDateString(),
    };

    state.reading.list.unshift(enriched);
    state.reading.list = state.reading.list.slice(0, 40);
    state.reading.selectedIndex = 0;

    if (Array.isArray(reading.glossary)) {
      registerDictionaryEntries(reading.glossary);
    }

    await saveUserAppData(state.user.uid, 'readings', { items: state.reading.list });
    renderReadingSection();
  } catch (error) {
    showToast(error.message, 'error');
    renderReadingSection();
  } finally {
    state.reading.loading = false;
    setButtonLoading(el.generateReadingBtn, false, 'Nueva lectura');
  }
}

function renderReadingSection() {
  const list = state.reading.list || [];

  // Lista clicable de lecturas guardadas
  if (el.readingListContainer) {
    if (list.length === 0) {
      el.readingListContainer.classList.add('hidden');
      el.readingListContainer.innerHTML = '';
    } else {
      el.readingListContainer.classList.remove('hidden');
      el.readingListContainer.innerHTML = `
        <h3 class="text-xs font-bold uppercase tracking-wider text-slate-400">Tus lecturas guardadas (${list.length}) — Toca un título para abrirla</h3>
        <div class="flex flex-wrap gap-2">
          ${list
            .map((item, idx) => {
              const active = idx === state.reading.selectedIndex;
              return `
                <button type="button" data-open-reading="${idx}"
                  class="px-3 py-1.5 rounded-xl text-xs font-semibold border transition text-left ${
                    active
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                      : 'bg-slate-50 hover:bg-indigo-50 text-slate-700 border-slate-200'
                  }">
                  📖 ${escapeHtml(item.titleEn)} <span class="opacity-70 text-[10px]">(${escapeHtml(item.genreEs || '')})</span>
                </button>
              `;
            })
            .join('')}
        </div>
      `;
      el.readingListContainer.querySelectorAll('[data-open-reading]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.reading.selectedIndex = Number(btn.dataset.openReading);
          renderReadingSection();
        });
      });
    }
  }

  const r = list[state.reading.selectedIndex];
  if (!r || !Array.isArray(r.paragraphs)) return;

  const fullTextEn = r.paragraphs.map((p) => p.en).join(' ');

  el.readingContainer.innerHTML = `
    <article class="vocab-card rounded-2xl p-5 sm:p-7 space-y-5">
      <div class="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-sky-50 text-sky-700 border border-sky-200">
            📖 ${escapeHtml(r.genreEs || 'Historia corta')} · ${escapeHtml(r.createdAtDate || '')}
          </span>
          <h3 class="mt-2 text-2xl font-extrabold text-slate-900">${wrapEnglishWords(r.titleEn)}</h3>
          <div class="mt-1">
            <button type="button" data-toggle-translation="reading-title-es" class="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700">
              👁️ Descubrir traducción
            </button>
            <p id="reading-title-es" class="hidden text-xs text-slate-500 mt-0.5">${escapeHtml(r.titleEs)}</p>
          </div>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <button type="button" data-speak-slow="${escapeAttr(fullTextEn)}" class="px-3 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-xs font-semibold text-slate-700">
            🐢 Leer lento
          </button>
          <button type="button" data-speak="${escapeAttr(fullTextEn)}" class="px-3.5 h-10 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-xs font-semibold text-indigo-700 flex items-center gap-1.5">
            ${speakerIconSvg('w-4 h-4')} Escuchar todo
          </button>
        </div>
      </div>

      <p class="text-[11px] text-slate-400">💡 Pasa el mouse o toca cualquier palabra subrayada en inglés para ver su traducción y pronunciación.</p>

      <div class="space-y-4">
        ${r.paragraphs
          .map(
            (p, idx) => `
            <div class="rounded-2xl bg-slate-50/80 border border-slate-200/80 p-4 space-y-2.5">
              <div class="flex items-start justify-between gap-2">
                <p class="text-base font-medium text-slate-900 leading-relaxed">${wrapEnglishWords(p.en)}</p>
                <button type="button" data-speak="${escapeAttr(p.en)}" class="shrink-0 w-8 h-8 rounded-lg bg-white border border-slate-200 text-indigo-600 flex items-center justify-center">
                  ${speakerIconSvg('w-4 h-4')}
                </button>
              </div>
              <div>
                <button type="button" data-toggle-translation="read-p-es-${idx}" class="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700">
                  👁️ Descubrir traducción
                </button>
                <p id="read-p-es-${idx}" class="hidden mt-1.5 text-sm text-slate-600 leading-relaxed">${escapeHtml(p.es)}</p>
              </div>
            </div>
          `
          )
          .join('')}
      </div>
    </article>
  `;
}

// --- DICCIONARIO INTERACTIVO FLOTANTE (HOVER / TAP EN CUALQUIER PALABRA EN INGLÉS) ---
let dictHoverTimer = null;
let dictActiveWordEl = null;

function syncUserVocabularyToDictionary() {
  const entries = [];
  for (const item of state.allWords) {
    if (!item?.word || item.type === 'expression') continue;
    entries.push({
      word: item.word,
      translationEs: item.translation,
      phoneticEs: getPronunciationForTense(item, 'base'),
    });
    if (item.forms?.past) {
      entries.push({
        word: item.forms.past,
        translationEs: `${item.translation} (pasado)`,
        phoneticEs: getPronunciationForTense(item, 'past'),
      });
    }
    if (item.forms?.participle) {
      entries.push({
        word: item.forms.participle,
        translationEs: `${item.translation} (participio)`,
        phoneticEs: getPronunciationForTense(item, 'participle'),
      });
    }
  }
  registerDictionaryEntries(entries);
}

function initDictionaryTooltip() {
  if (!el.dictTooltip) return;

  document.addEventListener('mouseover', (e) => {
    const wordEl = e.target.closest('.dict-word');
    if (!wordEl) return;
    clearTimeout(dictHoverTimer);
    dictHoverTimer = setTimeout(() => {
      showDictionaryForElement(wordEl);
    }, 280);
  });

  document.addEventListener('mouseout', (e) => {
    const wordEl = e.target.closest('.dict-word');
    if (wordEl) {
      clearTimeout(dictHoverTimer);
    }
  });

  document.addEventListener('click', (e) => {
    const wordEl = e.target.closest('.dict-word');
    if (wordEl) {
      e.stopPropagation();
      clearTimeout(dictHoverTimer);
      showDictionaryForElement(wordEl);
      return;
    }
    if (!e.target.closest('#dict-tooltip')) {
      hideDictionaryTooltip();
    }
  });
}

function hideDictionaryTooltip() {
  if (!el.dictTooltip) return;
  el.dictTooltip.classList.add('hidden');
  dictActiveWordEl = null;
}

function positionDictTooltip(targetEl) {
  const rect = targetEl.getBoundingClientRect();
  const tip = el.dictTooltip;
  tip.classList.remove('hidden');
  const tipRect = tip.getBoundingClientRect();
  let top = rect.top - tipRect.height - 10;
  if (top < 10) top = rect.bottom + 10;
  let left = rect.left + rect.width / 2 - tipRect.width / 2;
  left = Math.max(10, Math.min(left, window.innerWidth - tipRect.width - 10));
  tip.style.top = `${top}px`;
  tip.style.left = `${left}px`;
}

async function showDictionaryForElement(wordEl) {
  const rawWord = wordEl.dataset.dictWord;
  if (!rawWord) return;
  dictActiveWordEl = wordEl;

  const local = lookupWordLocal(rawWord);
  if (local) {
    renderDictTooltipContent(rawWord, local.translationEs, local.phoneticEs);
    positionDictTooltip(wordEl);
    return;
  }

  // Fallback a Gemini solo si la palabra no está en diccionario base/glosario/caché
  el.dictTooltip.innerHTML = `
    <div class="flex items-center justify-between gap-3">
      <strong class="text-sm text-white">${escapeHtml(rawWord)}</strong>
      <span class="text-[11px] text-indigo-300 animate-pulse">Buscando...</span>
    </div>
  `;
  positionDictTooltip(wordEl);

  if (!state.user?.email) return;
  try {
    const entry = await requestLookupWord({ userEmail: state.user.email, word: rawWord });
    if (entry && entry.translationEs) {
      registerDictionaryEntries([
        { word: rawWord, translationEs: entry.translationEs, phoneticEs: entry.phoneticEs },
      ]);
      if (dictActiveWordEl === wordEl) {
        renderDictTooltipContent(rawWord, entry.translationEs, entry.phoneticEs);
        positionDictTooltip(wordEl);
      }
    }
  } catch {
    if (dictActiveWordEl === wordEl) {
      renderDictTooltipContent(rawWord, 'No disponible ahora', '');
    }
  }
}

function renderDictTooltipContent(word, translationEs, phoneticEs) {
  el.dictTooltip.innerHTML = `
    <div class="flex items-start justify-between gap-2.5">
      <div>
        <p class="text-sm font-extrabold text-white leading-tight">${escapeHtml(word)}</p>
        <p class="text-xs font-semibold text-emerald-300 mt-0.5">${escapeHtml(translationEs)}</p>
        ${
          phoneticEs
            ? `<p class="text-[11px] text-indigo-200 mt-1">🗣️ Suena: <span class="font-mono text-white">${escapeHtml(phoneticEs)}</span></p>`
            : ''
        }
      </div>
      <button type="button" data-speak="${escapeAttr(word)}" class="shrink-0 w-8 h-8 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white flex items-center justify-center">
        ${speakerIconSvg('w-4 h-4')}
      </button>
    </div>
  `;
}

// --- MÚSICA, VIDEOS CORTOS (<10 MIN) Y SERIE DE TV (SINCRONIZADO EN FIRESTORE + LISTAS PERSISTENTES) ---
function getMediaStorageKey() {
  return state.user ? `vocab_media_state_${state.user.uid}` : '';
}

function saveMediaState() {
  const payload = {
    songsList: state.songsList.slice(0, 40),
    shortVideosList: state.shortVideosList.slice(0, 40),
    activeSeries: state.activeSeries,
    completedSeries: state.completedSeries.slice(0, 40),
  };
  const key = getMediaStorageKey();
  if (key) localStorage.setItem(key, JSON.stringify(payload));
  if (state.user) {
    saveUserAppData(state.user.uid, 'media', { data: payload });
  }
}

function restoreMediaStateLocal() {
  const key = getMediaStorageKey();
  if (!key) return;
  try {
    const saved = JSON.parse(localStorage.getItem(key) || 'null');
    if (saved) {
      if (Array.isArray(saved.songsList)) state.songsList = saved.songsList;
      else if (saved.todaySong) state.songsList = [saved.todaySong];
      if (Array.isArray(saved.shortVideosList)) state.shortVideosList = saved.shortVideosList;
      state.activeSeries = saved.activeSeries || null;
      state.completedSeries = Array.isArray(saved.completedSeries) ? saved.completedSeries : [];
    }
  } catch {
    // ignorar
  }
}

function addSongToList(song) {
  if (!song || !song.title) return;
  const existsIdx = state.songsList.findIndex(
    (s) => s.title.toLowerCase() === song.title.toLowerCase()
  );
  if (existsIdx >= 0) {
    state.selectedSongIndex = existsIdx;
  } else {
    state.songsList.unshift({ ...song, addedAt: getLocalDateString() });
    state.selectedSongIndex = 0;
  }
  saveMediaState();
  renderMediaSection();
}

function addShortVideoToList(video) {
  if (!video || !video.title) return;
  const existsIdx = state.shortVideosList.findIndex(
    (v) => v.title.toLowerCase() === video.title.toLowerCase()
  );
  if (existsIdx >= 0) {
    state.selectedVideoIndex = existsIdx;
  } else {
    state.shortVideosList.unshift({ ...video, addedAt: getLocalDateString() });
    state.selectedVideoIndex = 0;
  }
  saveMediaState();
  renderMediaSection();
}

function getPlatformButtonInfo(platformName, title) {
  const p = String(platformName || '').toLowerCase();
  const q = encodeURIComponent(title);

  if (p.includes('hbo') || p.includes('max')) {
    return { label: 'Max (HBO)', url: `https://play.max.com/search?q=${q}`, cls: 'bg-purple-700 hover:bg-purple-800 text-white' };
  }
  if (p.includes('netflix')) {
    return { label: 'Netflix', url: `https://www.netflix.com/search?q=${q}`, cls: 'bg-red-600 hover:bg-red-700 text-white' };
  }
  if (p.includes('disney')) {
    return { label: 'Disney+', url: `https://www.disneyplus.com/search?q=${q}`, cls: 'bg-blue-700 hover:bg-blue-800 text-white' };
  }
  if (p.includes('prime') || p.includes('amazon')) {
    return { label: 'Prime Video', url: `https://www.primevideo.com/search?phrase=${q}`, cls: 'bg-sky-600 hover:bg-sky-700 text-white' };
  }
  if (p.includes('apple')) {
    return { label: 'Apple TV+', url: `https://tv.apple.com/search?term=${q}`, cls: 'bg-slate-900 hover:bg-black text-white' };
  }
  if (p.includes('paramount')) {
    return { label: 'Paramount+', url: `https://www.paramountplus.com/search/?query=${q}`, cls: 'bg-blue-600 hover:bg-blue-700 text-white' };
  }
  if (p.includes('crunchyroll')) {
    return { label: 'Crunchyroll', url: `https://www.crunchyroll.com/search?q=${q}`, cls: 'bg-orange-500 hover:bg-orange-600 text-white' };
  }
  if (p.includes('spotify')) {
    return { label: 'Spotify', url: `https://open.spotify.com/search/${q}`, cls: 'bg-emerald-600 hover:bg-emerald-700 text-white' };
  }
  return { label: platformName || 'YouTube', url: `https://www.youtube.com/results?search_query=${q}+english`, cls: 'bg-rose-600 hover:bg-rose-700 text-white' };
}

async function handleRefreshSong() {
  if (state.isLoadingSong) return;
  state.isLoadingSong = true;
  setButtonLoading(el.refreshSongBtn, true, 'Buscando...');
  try {
    const excludeTitles = state.songsList.map((s) => s.title);
    const media = await requestMediaRecommendations({
      userEmail: state.user.email,
      profile: state.profile || DEFAULT_PROFILE,
      lessonWords: getCurrentLessonContextItems().map((it) => it.word),
      excludeTitles,
      favoriteGenres: getAllSelectedGenres(),
      mode: 'song',
    });
    if (media?.song) addSongToList(media.song);
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    state.isLoadingSong = false;
    setButtonLoading(el.refreshSongBtn, false, '🎵 Otra canción');
  }
}

async function handleRefreshVideo() {
  if (state.isLoadingVideo) return;
  state.isLoadingVideo = true;
  setButtonLoading(el.refreshVideoBtn, true, 'Buscando...');
  try {
    const excludeTitles = state.shortVideosList.map((v) => v.title);
    const media = await requestMediaRecommendations({
      userEmail: state.user.email,
      profile: state.profile || DEFAULT_PROFILE,
      lessonWords: getCurrentLessonContextItems().map((it) => it.word),
      excludeTitles,
      favoriteGenres: getAllSelectedGenres(),
      mode: 'video',
    });
    if (media?.shortVideo) addShortVideoToList(media.shortVideo);
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    state.isLoadingVideo = false;
    setButtonLoading(el.refreshVideoBtn, false, '🎥 Video corto (<10 min)');
  }
}

async function handleRecommendSeries() {
  if (state.activeSeries) {
    showToast('Primero marca tu serie/película actual como terminada para pedir otra.', 'info');
    return;
  }
  if (state.isLoadingSeries) return;
  state.isLoadingSeries = true;
  setButtonLoading(el.recommendSeriesBtn, true, 'Buscando serie...');
  try {
    const excludeTitles = state.completedSeries.map((s) => s.title).filter(Boolean);
    const media = await requestMediaRecommendations({
      userEmail: state.user.email,
      profile: state.profile || DEFAULT_PROFILE,
      lessonWords: getCurrentLessonContextItems().map((it) => it.word),
      excludeTitles,
      favoriteGenres: getAllSelectedGenres(),
      mode: 'series',
    });
    if (media?.watchOrListen) {
      state.activeSeries = { ...media.watchOrListen, startedAt: getLocalDateString() };
      state.selectedCompletedSeriesIndex = -1;
      saveMediaState();
      renderMediaSection();
      showToast('¡Serie/Película asignada y sincronizada! Mírala y márcala al terminar.', 'success');
    }
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    state.isLoadingSeries = false;
    renderMediaSection();
  }
}

function renderSeriesDetailCard(watch, isCompletedView = false) {
  const q = encodeURIComponent(watch.title);
  const primaryPlat = getPlatformButtonInfo(watch.platform, watch.title);
  const allPlatforms = [
    { label: 'Netflix', url: `https://www.netflix.com/search?q=${q}`, cls: 'bg-red-600 hover:bg-red-700 text-white' },
    { label: 'Max (HBO)', url: `https://play.max.com/search?q=${q}`, cls: 'bg-purple-700 hover:bg-purple-800 text-white' },
    { label: 'Disney+', url: `https://www.disneyplus.com/search?q=${q}`, cls: 'bg-blue-700 hover:bg-blue-800 text-white' },
    { label: 'Prime Video', url: `https://www.primevideo.com/search?phrase=${q}`, cls: 'bg-sky-600 hover:bg-sky-700 text-white' },
    { label: 'Apple TV+', url: `https://tv.apple.com/search?term=${q}`, cls: 'bg-slate-900 hover:bg-black text-white' },
    { label: 'YouTube', url: `https://www.youtube.com/results?search_query=${q}+english`, cls: 'bg-rose-600 hover:bg-rose-700 text-white' },
  ];

  return `
    <article class="vocab-card rounded-2xl p-5 sm:p-6 space-y-4 border-2 ${isCompletedView ? 'border-emerald-200' : 'border-indigo-200'}">
      <div class="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div>
          <div class="flex flex-wrap items-center gap-2">
            <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
              🎬 ${escapeHtml(watch.format || 'Serie / Película')} · Nivel ${escapeHtml(state.profile?.englishLevel || 'A1')}
            </span>
            <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
              isCompletedView
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-amber-50 text-amber-700 border border-amber-200'
            }">
              ${isCompletedView ? '✓ Terminada' : 'En curso (ver de principio a fin)'}
            </span>
          </div>
          <h3 class="mt-2 text-2xl font-extrabold text-slate-900">${escapeHtml(watch.title)}</h3>
          <p class="text-xs text-slate-500 mt-0.5">Disponible habitualmente en: <strong class="text-slate-800">${escapeHtml(watch.platform || 'Streaming')}</strong></p>
        </div>
        ${
          !isCompletedView
            ? `<button id="complete-series-btn" type="button" class="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shrink-0">✓ Marcar como terminada</button>`
            : ''
        }
      </div>

      ${watch.reasonEs ? `<p class="text-xs text-slate-600 leading-relaxed">${escapeHtml(watch.reasonEs)}</p>` : ''}

      ${
        watch.studyTipEs
          ? `<div class="rounded-xl bg-indigo-50/70 border border-indigo-100 px-3.5 py-2.5 text-xs text-indigo-900">💡 <strong>Cómo verla para aprender más:</strong> ${escapeHtml(watch.studyTipEs)}</div>`
          : ''
      }

      <div class="space-y-2">
        <a href="${primaryPlat.url}" target="_blank" rel="noopener noreferrer"
          class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold shadow-sm transition ${primaryPlat.cls}">
          ▶ Buscar ahora en ${escapeHtml(primaryPlat.label)}
        </a>
        <div>
          <span class="block text-[11px] font-semibold text-slate-400 mb-1.5">También buscar en otras plataformas:</span>
          <div class="flex flex-wrap gap-1.5">
            ${allPlatforms
              .map(
                (pl) =>
                  `<a href="${pl.url}" target="_blank" rel="noopener noreferrer" class="px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${pl.cls}">${pl.label}</a>`
              )
              .join('')}
          </div>
        </div>
      </div>
    </article>
  `;
}

function renderMediaSection() {
  if (!el.mediaContainer) return;

  if (el.recommendSeriesBtn) {
    if (state.activeSeries) {
      el.recommendSeriesBtn.disabled = true;
      el.recommendSeriesBtn.textContent = '🔒 Serie en curso';
      el.recommendSeriesBtn.classList.add('opacity-60', 'cursor-not-allowed');
    } else {
      el.recommendSeriesBtn.disabled = false;
      el.recommendSeriesBtn.textContent = '🎬 Recomendar serie / película';
      el.recommendSeriesBtn.classList.remove('opacity-60', 'cursor-not-allowed');
    }
  }

  // 1. BLOQUE CANCIONES (Tarjeta activa + Lista clicable persistente)
  const song = state.songsList[state.selectedSongIndex] || state.songsList[0] || null;
  const songListChips =
    state.songsList.length > 1
      ? `
        <div class="pt-3 border-t border-slate-100 space-y-1.5">
          <span class="block text-[11px] font-bold uppercase tracking-wider text-slate-400">Canciones guardadas (${state.songsList.length})</span>
          <div class="flex flex-wrap gap-1.5">
            ${state.songsList
              .map((s, idx) => {
                const active = idx === state.selectedSongIndex;
                return `<button type="button" data-select-song="${idx}" class="px-2.5 py-1 rounded-lg text-xs font-semibold border transition ${
                  active ? 'bg-pink-600 text-white border-pink-600' : 'bg-slate-50 hover:bg-pink-50 text-slate-700 border-slate-200'
                }">🎵 ${escapeHtml(s.title)}</button>`;
              })
              .join('')}
          </div>
        </div>
      `
      : '';

  const songCardHtml = song
    ? (() => {
        const q = encodeURIComponent(`${song.title} ${song.artist}`);
        return `
          <article class="vocab-card rounded-2xl p-5 sm:p-6 space-y-3.5">
            <div class="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
              <div>
                <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-pink-50 text-pink-700 border border-pink-200">
                  🎵 Canción · Nivel ${escapeHtml(state.profile?.englishLevel || 'A1')}
                </span>
                <h3 class="mt-2 text-xl font-extrabold text-slate-900">${escapeHtml(song.title)}</h3>
                <p class="text-sm font-semibold text-indigo-600">${escapeHtml(song.artist)}</p>
              </div>
              <div class="flex flex-wrap gap-2 shrink-0">
                <a href="https://www.youtube.com/results?search_query=${q}+lyrics" target="_blank" rel="noopener noreferrer" class="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition">▶ YouTube</a>
                <a href="https://open.spotify.com/search/${q}" target="_blank" rel="noopener noreferrer" class="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition">🎧 Spotify</a>
              </div>
            </div>
            <p class="text-xs text-slate-600 leading-relaxed">${escapeHtml(song.reasonEs)}</p>
            <div class="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
              <span class="block text-[11px] font-bold uppercase text-indigo-600 mb-1">Frase clave de la canción</span>
              <div class="flex items-start justify-between gap-2">
                <p class="text-sm font-semibold text-slate-900">"${wrapEnglishWords(song.keyLyricEn)}"</p>
                <button type="button" data-speak="${escapeAttr(song.keyLyricEn)}" class="shrink-0 w-8 h-8 rounded-lg bg-white border border-slate-200 text-indigo-600 flex items-center justify-center">
                  ${speakerIconSvg('w-4 h-4')}
                </button>
              </div>
              <div class="mt-1.5">
                <button type="button" data-toggle-translation="song-lyric-es" class="text-[11px] font-semibold text-indigo-600">👁️ Descubrir traducción</button>
                <p id="song-lyric-es" class="hidden mt-1 text-xs text-slate-500">${escapeHtml(song.keyLyricEs)}</p>
              </div>
            </div>
            ${songListChips}
          </article>
        `;
      })()
    : `<div class="vocab-card rounded-2xl p-6 text-center text-sm text-slate-500">Pulsa <strong class="text-pink-600">🎵 Otra canción</strong> o genera tu Lección de Hoy.</div>`;

  // 2. BLOQUE VIDEOS CORTOS (<10 MIN) YOUTUBE PODCAST
  const video = state.shortVideosList[state.selectedVideoIndex] || state.shortVideosList[0] || null;
  const videoListChips =
    state.shortVideosList.length > 1
      ? `
        <div class="pt-3 border-t border-slate-100 space-y-1.5">
          <span class="block text-[11px] font-bold uppercase tracking-wider text-slate-400">Videos cortos guardados (${state.shortVideosList.length})</span>
          <div class="flex flex-wrap gap-1.5">
            ${state.shortVideosList
              .map((v, idx) => {
                const active = idx === state.selectedVideoIndex;
                return `<button type="button" data-select-video="${idx}" class="px-2.5 py-1 rounded-lg text-xs font-semibold border transition ${
                  active ? 'bg-rose-600 text-white border-rose-600' : 'bg-slate-50 hover:bg-rose-50 text-slate-700 border-slate-200'
                }">🎥 ${escapeHtml(v.title)}</button>`;
              })
              .join('')}
          </div>
        </div>
      `
      : '';

  const videoCardHtml = video
    ? (() => {
        const ytQuery = encodeURIComponent(video.searchQuery || `${video.title} ${video.channel}`);
        return `
          <article class="vocab-card rounded-2xl p-5 sm:p-6 space-y-3">
            <div class="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
              <div>
                <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                  🎥 Video / Podcast corto (${escapeHtml(video.durationEs || '≤10 min')})
                </span>
                <h3 class="mt-2 text-lg font-extrabold text-slate-900">${escapeHtml(video.title)}</h3>
                <p class="text-xs font-semibold text-indigo-600">Canal: ${escapeHtml(video.channel || 'YouTube')}</p>
              </div>
              <a href="https://www.youtube.com/results?search_query=${ytQuery}" target="_blank" rel="noopener noreferrer"
                class="shrink-0 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition">
                ▶ Ver en YouTube
              </a>
            </div>
            <p class="text-xs text-slate-600 leading-relaxed">${escapeHtml(video.reasonEs)}</p>
            <p class="text-xs text-indigo-900 bg-indigo-50/70 border border-indigo-100 rounded-xl px-3 py-2">💡 ${escapeHtml(video.studyTipEs)}</p>
            ${videoListChips}
          </article>
        `;
      })()
    : `<div class="vocab-card rounded-2xl p-5 text-center text-xs text-slate-500">Pulsa <strong class="text-rose-600">🎥 Video corto (&lt;10 min)</strong> arriba para recibir un podcast/video corto de YouTube acorde a tu nivel.</div>`;

  // 3. BLOQUE SERIE / PELÍCULA EN CURSO + HISTORIAL CLICABLE
  const seriesToShow =
    state.selectedCompletedSeriesIndex >= 0
      ? state.completedSeries[state.selectedCompletedSeriesIndex]
      : state.activeSeries;
  const isShowingCompleted = state.selectedCompletedSeriesIndex >= 0 && Boolean(seriesToShow);

  const seriesCardHtml = seriesToShow
    ? renderSeriesDetailCard(seriesToShow, isShowingCompleted)
    : `
      <div class="vocab-card rounded-2xl p-6 text-center space-y-2">
        <p class="text-sm font-semibold text-slate-700">No tienes ninguna serie o película en curso.</p>
        <p class="text-xs text-slate-500">Pulsa <strong class="text-indigo-600">🎬 Recomendar serie / película</strong> arriba. Se sincroniza entre tu celular y PC y no cambia hasta marcarla como terminada.</p>
      </div>
    `;

  const completedHtml =
    state.completedSeries.length > 0 || state.activeSeries
      ? `
        <div class="vocab-card rounded-2xl p-4 space-y-2">
          <h4 class="text-xs font-bold uppercase tracking-wider text-slate-400">Tus Series y Películas — Toca para abrir su tarjeta</h4>
          <div class="flex flex-wrap gap-2">
            ${
              state.activeSeries
                ? `<button type="button" data-open-series="-1" class="px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                    state.selectedCompletedSeriesIndex === -1
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-indigo-50 text-indigo-700 border-indigo-200'
                  }">▶ En curso: ${escapeHtml(state.activeSeries.title)}</button>`
                : ''
            }
            ${state.completedSeries
              .map((s, idx) => {
                const active = state.selectedCompletedSeriesIndex === idx;
                return `<button type="button" data-open-series="${idx}" class="px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                  active
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                }">✓ ${escapeHtml(s.title)}</button>`;
              })
              .join('')}
          </div>
        </div>
      `
      : '';

  el.mediaContainer.innerHTML = songCardHtml + videoCardHtml + seriesCardHtml + completedHtml;

  el.mediaContainer.querySelectorAll('[data-select-song]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedSongIndex = Number(btn.dataset.selectSong);
      renderMediaSection();
    });
  });

  el.mediaContainer.querySelectorAll('[data-select-video]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedVideoIndex = Number(btn.dataset.selectVideo);
      renderMediaSection();
    });
  });

  el.mediaContainer.querySelectorAll('[data-open-series]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedCompletedSeriesIndex = Number(btn.dataset.openSeries);
      renderMediaSection();
    });
  });

  document.getElementById('complete-series-btn')?.addEventListener('click', () => {
    if (!state.activeSeries) return;
    state.completedSeries.unshift({
      ...state.activeSeries,
      finishedAt: getLocalDateString(),
    });
    state.activeSeries = null;
    state.selectedCompletedSeriesIndex = -1;
    saveMediaState();
    renderMediaSection();
    showToast('¡Genial! Serie marcada como terminada y sincronizada. Ya puedes pedir otra.', 'success');
  });
}

// --- MONÓLOGO ESCRITO + CORRECCIÓN GRAMATICAL ---
async function handleNewMonologuePrompt() {
  if (state.monologue.loadingPrompt) return;
  state.monologue.loadingPrompt = true;
  state.monologue.evaluation = null;
  el.monologueResultBox.innerHTML = '';
  setButtonLoading(el.newMonologueBtn, true, 'Generando tema...');
  el.monologuePromptBox.innerHTML = `<p class="text-sm text-indigo-600 text-center py-4 animate-pulse">Creando un tema adaptado a tu nivel y rutina...</p>`;

  try {
    const lessonWords = getCurrentLessonContextItems().map((it) => it.word);
    const promptObj = await requestMonologuePrompt({
      userEmail: state.user.email,
      profile: state.profile || DEFAULT_PROFILE,
      lessonWords,
    });
    state.monologue.prompt = promptObj;
    renderMonologuePrompt();
  } catch (error) {
    showToast(error.message, 'error');
    el.monologuePromptBox.innerHTML = `<p class="text-sm text-rose-600 text-center py-4">${escapeHtml(error.message)}</p>`;
  } finally {
    state.monologue.loadingPrompt = false;
    setButtonLoading(el.newMonologueBtn, false, 'Nuevo tema');
  }
}

function renderMonologuePrompt() {
  const p = state.monologue.prompt;
  if (!p) return;
  const pills = (p.suggestedWords || [])
    .map(
      (w) =>
        `<span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">${escapeHtml(w)}</span>`
    )
    .join('');

  el.monologuePromptBox.innerHTML = `
    <div class="space-y-3">
      <div>
        <span class="text-[11px] font-bold uppercase tracking-wider text-indigo-600">Tema del monólogo</span>
        <h3 class="text-lg font-extrabold text-slate-900 mt-0.5">${escapeHtml(p.titleEs)}</h3>
      </div>
      <p class="text-sm text-slate-600 leading-relaxed">${escapeHtml(p.instructionsEs)}</p>
      ${
        pills
          ? `<div><span class="block text-[11px] font-semibold text-slate-400 mb-1.5">Palabras sugeridas para incluir:</span><div class="flex flex-wrap gap-1.5">${pills}</div></div>`
          : ''
      }
      ${
        p.starterEn
          ? `<p class="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">💡 Puedes empezar así: <strong class="text-slate-800">"${escapeHtml(p.starterEn)}"</strong></p>`
          : ''
      }
    </div>
  `;
}

async function handleGradeMonologue(e) {
  e.preventDefault();
  if (state.monologue.loadingGrade) return;
  const userTextEn = el.monologueTextarea.value.trim();
  if (!userTextEn) {
    showToast('Escribe tu monólogo en inglés primero.', 'info');
    return;
  }

  state.monologue.loadingGrade = true;
  setButtonLoading(el.gradeMonologueBtn, true, 'Calificando gramática...');
  el.monologueResultBox.innerHTML = `<div class="vocab-card rounded-2xl p-6 text-center text-sm text-indigo-600 animate-pulse">Analizando tu gramática y preparando correcciones...</div>`;

  try {
    const topic = state.monologue.prompt?.titleEs || 'Monólogo libre en inglés';
    const evaluation = await requestGradeMonologue({
      userEmail: state.user.email,
      profile: state.profile || DEFAULT_PROFILE,
      topic,
      userTextEn,
    });
    state.monologue.evaluation = evaluation;
    renderMonologueEvaluation();

    // Si hubo errores en el Monólogo, convertirlos automáticamente en Lección Extra + Tarjetas SM-2
    if (Array.isArray(evaluation.mistakes) && evaluation.mistakes.length > 0) {
      await convertMistakesToExtraLessonAndCards('Monólogo', topic, evaluation.mistakes);
    }
  } catch (error) {
    showToast(error.message, 'error');
    el.monologueResultBox.innerHTML = '';
  } finally {
    state.monologue.loadingGrade = false;
    setButtonLoading(el.gradeMonologueBtn, false, 'Calificar mi gramática');
  }
}

function renderMonologueEvaluation() {
  const ev = state.monologue.evaluation;
  if (!ev) return;

  const mistakesHtml =
    Array.isArray(ev.mistakes) && ev.mistakes.length > 0
      ? `
        <div class="space-y-2.5">
          <h4 class="text-xs font-bold uppercase tracking-wider text-rose-600">Correcciones de gramática</h4>
          ${ev.mistakes
            .map(
              (m) => `
              <div class="rounded-xl bg-rose-50/60 border border-rose-200 p-3 space-y-1">
                <p class="text-xs">
                  <span class="line-through text-rose-600 font-medium">${escapeHtml(m.original)}</span>
                  <span class="mx-1.5 text-slate-400">→</span>
                  <span class="text-emerald-700 font-bold">${escapeHtml(m.correction)}</span>
                </p>
                <p class="text-xs text-slate-600">${escapeHtml(m.explanationEs)}</p>
              </div>
            `
            )
            .join('')}
        </div>
      `
      : `<div class="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs font-semibold text-emerald-700">✨ ¡No se encontraron errores gramaticales! Excelente trabajo.</div>`;

  el.monologueResultBox.innerHTML = `
    <article class="vocab-card rounded-2xl p-5 sm:p-6 space-y-4">
      <div class="flex items-center justify-between gap-3">
        <div>
          <span class="text-[11px] font-bold uppercase tracking-wider text-indigo-600">Evaluación de gramática</span>
          <h3 class="text-lg font-extrabold text-slate-900">Resultado de tu monólogo</h3>
        </div>
        <span class="px-3.5 py-1.5 rounded-2xl text-lg font-extrabold bg-indigo-600 text-white">
          ${ev.score}/100
        </span>
      </div>

      <div class="rounded-xl bg-emerald-50/70 border border-emerald-200 p-4 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[11px] font-bold uppercase text-emerald-700">Versión corregida y natural</span>
          <div class="flex items-center gap-1.5">
            <button type="button" data-speak-slow="${escapeAttr(ev.correctedTextEn)}" class="px-2 h-8 rounded-lg bg-white border border-emerald-200 text-xs font-semibold text-slate-700">🐢</button>
            <button type="button" data-speak="${escapeAttr(ev.correctedTextEn)}" class="w-8 h-8 rounded-lg bg-white border border-emerald-200 text-emerald-700 flex items-center justify-center">
              ${speakerIconSvg('w-4 h-4')}
            </button>
          </div>
        </div>
        <p class="text-sm font-semibold text-slate-900 leading-relaxed">${wrapEnglishWords(ev.correctedTextEn)}</p>
      </div>

      ${mistakesHtml}

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
        <div class="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700">
          <strong class="block text-slate-900 mb-0.5">✅ Qué hiciste bien</strong>
          ${escapeHtml(ev.strengthsEs)}
        </div>
        <div class="rounded-xl bg-indigo-50/70 border border-indigo-100 p-3 text-xs text-indigo-900">
          <strong class="block text-indigo-950 mb-0.5">💡 Consejo para la próxima</strong>
          ${escapeHtml(ev.tipEs)}
        </div>
      </div>
    </article>
  `;
}

// --- REPASO SM-2 (Anki real con minutos/días + Bidireccional ES↔EN) ---
function renderReviewDirectionButtons() {
  el.reviewDirectionButtons?.forEach((btn) => {
    const active = btn.dataset.reviewDir === state.reviewDirection;
    btn.className = active
      ? 'px-3 py-1.5 rounded-xl text-xs font-semibold bg-indigo-600 text-white transition'
      : 'px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition';
  });
}

function getEffectiveCardDirection(card) {
  if (state.reviewDirection === 'es-en') return 'es-en';
  if (state.reviewDirection === 'en-es') return 'en-es';
  // Modo mixto: alterna de forma determinista según contador + repeticiones
  const seed = (state.reviewCardCounter + (state.sessionRepeats[card.id] || 0)) % 2;
  return seed === 0 ? 'es-en' : 'en-es';
}

function renderReviewSection() {
  if (state.dueWords.length === 0) {
    el.reviewContainer.innerHTML = `
      <div class="vocab-card rounded-2xl p-8 text-center">
        <div class="mx-auto w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center text-2xl font-bold mb-4">
          ✓
        </div>
        <h3 class="text-lg font-bold text-slate-900">¡Repaso al día!</h3>
        <p class="mt-2 text-sm text-slate-500">
          No tienes tarjetas pendientes para hoy. Ve a <strong class="text-indigo-600">Lecciones</strong> o vuelve mañana.
        </p>
      </div>
    `;
    return;
  }

  if (state.reviewIndex >= state.dueWords.length) state.reviewIndex = 0;

  const card = state.dueWords[state.reviewIndex];
  const meta = TYPE_META[card.type] || TYPE_META.noun;
  const repeats = state.sessionRepeats[card.id] || 0;
  const previews = previewSm2Intervals(card.sm2, repeats);
  const activeTense = state.selectedTenses[card.id] || 'base';
  const tenses = parseTenseExamples(card);
  const currentExample = card.forms ? tenses[activeTense] || tenses.base : tenses.base;
  const activeWord = card.forms ? card.forms[activeTense] || card.word : card.word;
  const currentPronunciation = getPronunciationForTense(card, activeTense);
  const direction = getEffectiveCardDirection(card);
  const isEsToEn = direction === 'es-en';

  const formsHtml = card.forms
    ? `
      <div class="mt-4">
        <p class="text-[11px] font-medium text-slate-400 text-center mb-1.5">Toca un tiempo para escuchar y cambiar el ejemplo:</p>
        <div class="grid grid-cols-3 gap-2">
          ${['base', 'past', 'participle']
            .map((tKey) => {
              const isSel = activeTense === tKey;
              const val = card.forms[tKey] || '-';
              return `
                <button type="button" data-select-tense="${tKey}" data-word-id="${escapeAttr(card.id)}" data-form-word="${escapeAttr(val)}"
                  class="p-2.5 rounded-xl border text-center transition ${
                    isSel
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-slate-50 hover:bg-indigo-50 text-slate-800 border-slate-200'
                  }">
                  <span class="block text-[10px] uppercase font-semibold ${isSel ? 'text-indigo-100' : 'text-slate-400'}">${tKey}</span>
                  <span class="block text-sm font-bold mt-0.5">🔊 ${escapeHtml(val)}</span>
                </button>
              `;
            })
            .join('')}
        </div>
      </div>
    `
    : '';

  const frontBlock = isEsToEn
    ? `
      <div class="flex items-center justify-between gap-2">
        <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${meta.badgeClass}">
          ${meta.label}
        </span>
        <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
          🇪🇸 → 🇬🇧 Dilo en inglés
        </span>
      </div>

      <div class="my-7 text-center">
        <p class="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">¿Cómo se dice en inglés?</p>
        <h2 class="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">${escapeHtml(card.translation)}</h2>
      </div>
    `
    : `
      <div class="flex items-center justify-between gap-3">
        <div class="flex items-center gap-2">
          <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${meta.badgeClass}">
            ${meta.label}
          </span>
          <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
            🇬🇧 → 🇪🇸 Entender
          </span>
        </div>
        <div class="flex items-center gap-2">
          <button type="button" data-speak-slow="${escapeAttr(activeWord)}" class="px-2.5 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 text-xs font-semibold transition">
            🐢 Lento
          </button>
          <button type="button" data-speak="${escapeAttr(activeWord)}" class="w-10 h-10 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-600 flex items-center justify-center transition">
            ${speakerIconSvg()}
          </button>
        </div>
      </div>

      <div class="my-7 text-center">
        <h2 class="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900">${escapeHtml(activeWord)}</h2>
        ${
          currentPronunciation
            ? `<p class="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-indigo-50 border border-indigo-100 text-xs font-semibold text-indigo-700"><span>🗣️ Suena como:</span> <span class="font-mono text-indigo-900">${escapeHtml(currentPronunciation)}</span></p>`
            : ''
        }
      </div>
    `;

  const revealedAnswerHeader = isEsToEn
    ? `
      <div class="text-center space-y-2">
        <div class="flex items-center justify-center gap-2">
          <p class="text-2xl sm:text-3xl font-extrabold text-indigo-700">${escapeHtml(activeWord)}</p>
          <button type="button" data-speak-slow="${escapeAttr(activeWord)}" class="px-2 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-xs font-semibold text-slate-700">🐢</button>
          <button type="button" data-speak="${escapeAttr(activeWord)}" class="w-9 h-9 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-600 flex items-center justify-center">
            ${speakerIconSvg('w-4 h-4')}
          </button>
        </div>
        ${
          currentPronunciation
            ? `<p class="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-indigo-50 border border-indigo-100 text-xs font-semibold text-indigo-700"><span>🗣️ Suena como:</span> <span class="font-mono text-indigo-900">${escapeHtml(currentPronunciation)}</span></p>`
            : ''
        }
      </div>
    `
    : `
      <div class="text-center">
        <p class="text-xl font-bold text-emerald-600">${escapeHtml(card.translation)}</p>
      </div>
    `;

  el.reviewContainer.innerHTML = `
    <div class="flex items-center justify-between text-xs font-medium text-slate-500 mb-3 px-1">
      <span>Pendientes hoy: ${state.dueWords.length}</span>
      <span>Repeticiones hoy: ${repeats} · Nivel SM-2: ${card.sm2?.repetition ?? 0}</span>
    </div>

    <div class="vocab-card rounded-2xl p-5 sm:p-7">
      ${frontBlock}

      ${
        !state.reviewRevealed
          ? `<button id="reveal-answer-btn" type="button" class="btn-brand w-full py-3.5 rounded-xl font-semibold text-sm">Mostrar respuesta</button>`
          : `
            <div class="border-t border-slate-100 pt-5 space-y-4">
              ${revealedAnswerHeader}
              ${formsHtml}
              <div class="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
                ${card.forms ? `<span class="block text-[11px] font-bold uppercase text-indigo-600 mb-1">Ejemplo en ${TENSE_LABELS[activeTense]}</span>` : ''}
                <div class="flex items-start justify-between gap-2">
                  <p class="text-sm font-medium text-slate-800 leading-relaxed">"${wrapEnglishWords(currentExample.en)}"</p>
                  <button type="button" data-speak="${escapeAttr(currentExample.en)}" class="shrink-0 w-8 h-8 rounded-lg bg-white hover:bg-indigo-50 border border-slate-200 text-indigo-600 flex items-center justify-center">
                    ${speakerIconSvg('w-4 h-4')}
                  </button>
                </div>
                <div class="mt-1.5">
                  <button type="button" data-toggle-translation="rev-ex-es-${escapeAttr(card.id)}" class="text-[11px] font-semibold text-indigo-600">👁️ Descubrir traducción</button>
                  <p id="rev-ex-es-${escapeAttr(card.id)}" class="hidden mt-1 text-xs text-slate-500">${escapeHtml(currentExample.es)}</p>
                </div>
              </div>

              <div class="pt-2">
                <p class="text-xs text-center font-medium text-slate-500 mb-2.5">¿Qué tan bien la recordaste?</p>
                <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button type="button" data-rate="1" class="py-2.5 px-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 transition">
                    <span class="block text-sm font-bold">Muy difícil</span>
                    <span class="block text-[11px] font-semibold opacity-85">${previews[1]}</span>
                  </button>
                  <button type="button" data-rate="3" class="py-2.5 px-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-700 transition">
                    <span class="block text-sm font-bold">Difícil</span>
                    <span class="block text-[11px] font-semibold opacity-85">${previews[3]}</span>
                  </button>
                  <button type="button" data-rate="4" class="py-2.5 px-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 transition">
                    <span class="block text-sm font-bold">Bien</span>
                    <span class="block text-[11px] font-semibold opacity-85">${previews[4]}</span>
                  </button>
                  <button type="button" data-rate="5" class="py-2.5 px-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 transition">
                    <span class="block text-sm font-bold">Fácil</span>
                    <span class="block text-[11px] font-semibold opacity-85">${previews[5]}</span>
                  </button>
                </div>
              </div>
            </div>
          `
      }
    </div>
  `;

  document.getElementById('reveal-answer-btn')?.addEventListener('click', () => {
    state.reviewRevealed = true;
    renderReviewSection();
  });

  el.reviewContainer.querySelectorAll('[data-rate]').forEach((btn) => {
    btn.addEventListener('click', () => handleRateCard(card, Number(btn.dataset.rate)));
  });
}

async function handleRateCard(card, quality) {
  try {
    const repeats = state.sessionRepeats[card.id] || 0;
    const result = calculateAnkiSm2(card.sm2, quality, repeats);
    const nextSm2 = result.sm2;

    await updateWordSm2(state.user.uid, card.id, nextSm2);

    const updatedCard = { ...card, sm2: nextSm2 };
    state.allWords = state.allWords.map((w) => (w.id === card.id ? updatedCard : w));
    state.dueWords = state.dueWords.filter((w) => w.id !== card.id);

    if (result.requeueInSession) {
      // Incrementa contador de repeticiones hoy para acercar cada vez más el repaso
      state.sessionRepeats[card.id] = repeats + 1;
      // Reinsertar más cerca si delayMinutes es 1 min (posición 1) o un poco más adelante si es 3-5 min
      const insertPos =
        result.delayMinutes <= 1
          ? Math.min(1, state.dueWords.length)
          : Math.min(3, state.dueWords.length);
      state.dueWords.splice(insertPos, 0, updatedCard);
      showToast(`"${card.word}" volverá en ${result.label} en esta sesión.`, 'info');
    } else {
      delete state.sessionRepeats[card.id];
      showToast(`"${card.word}" programada en ${result.label} (${nextSm2.nextReviewDate}).`, 'success');
    }

    state.reviewCardCounter += 1;
    state.reviewRevealed = false;
    state.reviewIndex = 0;

    renderStats();
    renderReviewSection();
    renderLibrary();
  } catch (error) {
    showToast(`Error guardando repaso: ${error.message}`, 'error');
  }
}

// --- BIBLIOTECA ---
function renderLibrary() {
  const filtered = state.allWords.filter((item) => {
    const matchesType = state.libraryFilter === 'all' || item.type === state.libraryFilter;
    const q = state.librarySearch;
    const matchesQuery =
      !q ||
      item.word.toLowerCase().includes(q) ||
      (item.translation || '').toLowerCase().includes(q) ||
      (item.exampleContext || '').toLowerCase().includes(q);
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
      const tenses = parseTenseExamples(item);
      return `
        <div class="vocab-card rounded-2xl p-4">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <h4 class="text-lg font-bold text-slate-900">${escapeHtml(item.word)}</h4>
                <span class="px-2 py-0.5 rounded-full text-[11px] font-semibold border ${meta.badgeClass}">${meta.label}</span>
              </div>
              <p class="text-sm font-semibold text-emerald-600 mt-0.5">${escapeHtml(item.translation)}</p>
              ${
                item.forms
                  ? `<p class="text-xs text-slate-600 mt-1 font-mono">${escapeHtml(item.forms.base)} → ${escapeHtml(item.forms.past)} → ${escapeHtml(item.forms.participle)}</p>`
                  : ''
              }
              <p class="text-xs text-slate-500 mt-1.5">"${escapeHtml(tenses.base.en)}"</p>
              <p class="text-[11px] text-slate-400 mt-2">
                Próximo repaso: <span class="text-slate-700 font-medium">${escapeHtml(item.sm2?.nextReviewDate || '-')}</span> · Intervalo: ${item.sm2?.interval ?? 0}d
              </p>
            </div>
            <div class="flex flex-col gap-2 shrink-0">
              <button type="button" data-speak="${escapeAttr(item.word)}" class="w-9 h-9 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-600 flex items-center justify-center">
                ${speakerIconSvg('w-4 h-4')}
              </button>
              <button type="button" data-delete-word="${escapeAttr(item.id)}" class="w-9 h-9 rounded-xl bg-slate-100 hover:bg-rose-50 border border-slate-200 hover:border-rose-200 text-slate-400 hover:text-rose-600 flex items-center justify-center text-xs" title="Eliminar">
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
      if (!confirm(`¿Eliminar "${target?.word || wordId}" de tu biblioteca?`)) return;
      try {
        await deleteVocabularyWord(state.user.uid, wordId);
        state.allWords = state.allWords.filter((w) => w.id !== wordId);
        state.dueWords = state.dueWords.filter((w) => w.id !== wordId);
        state.todayGenerated = state.todayGenerated.filter((w) => w.id !== wordId);
        state.todaySentences = state.todaySentences.filter((w) => w.id !== wordId);
        renderStats();
        renderLessonsSection();
        renderReviewSection();
        renderLibrary();
        showToast('Eliminada.', 'info');
      } catch (error) {
        showToast(error.message, 'error');
      }
    });
  });
}

// --- PERFIL ---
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
    state.profile = await saveUserProfile(state.user.uid, {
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
    renderHeader();
    renderStats();
    renderLessonsSection();
    showToast('Perfil guardado correctamente.', 'success');
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    setButtonLoading(el.saveProfileBtn, false, 'Guardar perfil');
  }
}

// --- WEB SPEECH API (Voz natural en-US + pausada) ---
let cachedVoices = [];

function scoreEnglishVoice(voice) {
  let score = 0;
  const name = voice.name || '';
  const lang = voice.lang || '';
  if (lang === 'en-US') score += 40;
  else if (lang.startsWith('en-')) score += 20;
  else return -1;

  if (/natural|neural|online/i.test(name)) score += 60;
  if (/ava|andrew|aria|jenny|emma|brian|guy|samantha|siri|enhanced|premium/i.test(name)) score += 35;
  if (/google us english/i.test(name)) score += 50;
  if (/google/i.test(name)) score += 25;
  if (/desktop|david|zira|mark|espeak/i.test(name)) score -= 35;
  return score;
}

function getRankedEnglishVoices() {
  if (!('speechSynthesis' in window)) return [];
  const all = window.speechSynthesis.getVoices();
  if (all.length > 0) cachedVoices = all;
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
      .map(
        (v) =>
          `<option value="${escapeAttr(v.name)}" ${v.name === current ? 'selected' : ''}>${escapeHtml(v.name)} (${escapeHtml(v.lang)})</option>`
      )
      .join('');
}

function initSpeechVoices() {
  if (!('speechSynthesis' in window)) return;
  populateVoiceSelector();
  window.speechSynthesis.onvoiceschanged = () => populateVoiceSelector();
}

function speakEnglish(text, buttonEl, overrideRate = null) {
  if (!('speechSynthesis' in window)) {
    showToast('Tu navegador no soporta síntesis de voz.', 'error');
    return;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'en-US';
  utterance.rate = overrideRate ?? state.preferredVoiceRate ?? 0.82;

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

// --- Utilidades ---
function setButtonLoading(button, isLoading, label) {
  if (!button) return;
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
  toast.className = `toast-enter fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-sm w-[calc(100%-2rem)] px-4 py-3 rounded-xl border shadow-xl text-sm ${styles[type] || styles.info}`;
  toast.textContent = message;
  el.toastContainer.innerHTML = '';
  el.toastContainer.appendChild(toast);
  setTimeout(() => toast.remove(), 4200);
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
