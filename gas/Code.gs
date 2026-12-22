/**
 * Proxy Seguro en Google Apps Script para English Master AI (Costo $0).
 *
 * Propiedades de la secuencia de comandos (PropertiesService):
 * - GEMINI_API_KEY : Tu clave de API de Google AI Studio.
 * - ALLOWED_EMAILS : Los 2 correos autorizados separados por coma.
 * - GEMINI_MODEL   : (Opcional) Por defecto usa "gemini-3.5-flash-lite".
 *
 * Acciones soportadas en POST:
 * - "generate_vocabulary" : Genera palabras (con ejemplos en Presente, Pasado y Participio para verbos) + 5 oraciones cotidianas.
 * - "roleplay_turn"       : Juego de roles de 4 participaciones IA + 4 participaciones usuario según la lección.
 * - "generate_exam"       : Examen interactivo de 5 preguntas basado en la lección.
 * - "how_to_say"          : Responde "¿Cómo se dice...?" con inglés natural cotidiano + alternativa + fonética.
 */

var DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
var MAX_WORDS_PER_REQUEST = 15;
var DEFAULT_SENTENCE_COUNT = 5;

function doGet() {
  return buildJsonResponse({
    ok: true,
    service: 'english-master-ai-proxy',
    status: 'online',
  });
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return buildJsonResponse({ ok: false, error: 'Petición vacía. Se esperaba JSON.' });
    }

    var payload;
    try {
      payload = JSON.parse(e.postData.contents);
    } catch (parseErr) {
      return buildJsonResponse({ ok: false, error: 'El cuerpo de la petición no es un JSON válido.' });
    }

    var props = PropertiesService.getScriptProperties();
    var apiKey = (props.getProperty('GEMINI_API_KEY') || '').trim();
    var allowedEmailsRaw = (props.getProperty('ALLOWED_EMAILS') || '').trim();
    var model = (props.getProperty('GEMINI_MODEL') || DEFAULT_GEMINI_MODEL).trim();

    if (!apiKey) {
      return buildJsonResponse({ ok: false, error: 'Falta configurar GEMINI_API_KEY en PropertiesService.' });
    }
    if (!allowedEmailsRaw) {
      return buildJsonResponse({ ok: false, error: 'Falta configurar ALLOWED_EMAILS en PropertiesService.' });
    }

    // Validación estricta de lista blanca de correos
    var userEmail = String(payload.userEmail || '').trim().toLowerCase();
    var allowedEmails = allowedEmailsRaw
      .split(',')
      .map(function (email) {
        return email.trim().toLowerCase();
      })
      .filter(Boolean);

    if (!userEmail || allowedEmails.indexOf(userEmail) === -1) {
      return buildJsonResponse({
        ok: false,
        error: 'Acceso denegado: tu correo no está autorizado para usar este servicio.',
      });
    }

    var action = String(payload.action || 'generate_vocabulary').trim();

    if (action === 'roleplay_turn') {
      return handleRoleplayTurn(apiKey, model, payload);
    }
    if (action === 'generate_exam') {
      return handleGenerateExam(apiKey, model, payload);
    }
    if (action === 'how_to_say') {
      return handleHowToSay(apiKey, model, payload);
    }
    if (action === 'recommend_media') {
      return handleRecommendMedia(apiKey, model, payload);
    }
    if (action === 'generate_monologue_prompt') {
      return handleGenerateMonologuePrompt(apiKey, model, payload);
    }
    if (action === 'grade_monologue') {
      return handleGradeMonologue(apiKey, model, payload);
    }
    if (action === 'generate_reading') {
      return handleGenerateReading(apiKey, model, payload);
    }
    if (action === 'lookup_word') {
      return handleLookupWord(apiKey, model, payload);
    }

    return handleGenerateVocabulary(apiKey, model, payload);
  } catch (error) {
    return buildJsonResponse({
      ok: false,
      error: 'Error interno en el proxy: ' + (error && error.message ? error.message : String(error)),
    });
  }
}

/**
 * 1. Genera vocabulario personalizado (con ejemplos en 3 tiempos para verbos) + 5 oraciones cotidianas.
 */
function handleGenerateVocabulary(apiKey, model, payload) {
  var profile = payload.profile || {};
  var dailyGoal = profile.dailyGoal || {};
  var irregularVerbs = clampInt(dailyGoal.irregularVerbs, 0, 10, 2);
  var regularVerbs = clampInt(dailyGoal.regularVerbs, 0, 10, 1);
  var nouns = clampInt(dailyGoal.nouns, 0, 10, 2);
  var totalRequested = irregularVerbs + regularVerbs + nouns;
  var sentenceCount = clampInt(payload.sentenceCount, 0, 8, DEFAULT_SENTENCE_COUNT);

  if (totalRequested <= 0 && sentenceCount <= 0) {
    return buildJsonResponse({ ok: false, error: 'Debes solicitar al menos 1 palabra o 1 oración.' });
  }
  if (totalRequested > MAX_WORDS_PER_REQUEST) {
    return buildJsonResponse({
      ok: false,
      error: 'La meta diaria supera el límite máximo (' + MAX_WORDS_PER_REQUEST + ' palabras).',
    });
  }

  var rawExclude = Array.isArray(payload.excludeWords) ? payload.excludeWords : [];
  var excludeMap = {};
  var excludeList = [];
  for (var i = 0; i < rawExclude.length; i++) {
    var w = String(rawExclude[i] || '').trim().toLowerCase();
    if (w && !excludeMap[w]) {
      excludeMap[w] = true;
      excludeList.push(w);
    }
  }

  var name = String(profile.name || 'Estudiante').trim();
  var level = String(profile.englishLevel || 'A1').trim();
  var professions =
    Array.isArray(profile.professions) && profile.professions.length > 0
      ? profile.professions.join(', ')
      : 'Uso diario general';
  var routine = String(profile.dailyRoutine || 'Rutina cotidiana laboral y personal').trim();
  var excludeBlock = excludeList.length > 0 ? excludeList.join(', ') : '(ninguna todavía)';

  var prompt = [
    'Eres un profesor experto de inglés práctico para hispanohablantes.',
    'Genera la lección diaria de inglés ALTAMENTE PERSONALIZADA para:',
    '- Nombre: ' + name,
    '- Nivel (MCER): ' + level,
    '- Profesiones / intereses: ' + professions,
    '- Rutina diaria real: ' + routine,
    '',
    'PARTE 1 — VOCABULARIO CLAVE ("words", ' + totalRequested + ' elementos):',
    '- ' + irregularVerbs + ' verbo(s) irregular(es) (type: "irregular_verb")',
    '- ' + regularVerbs + ' verbo(s) regular(es) (type: "regular_verb")',
    '- ' + nouns + ' sustantivo(s) práctico(s) (type: "noun")',
    'IMPORTANTE PARA VERBOS ("irregular_verb" y "regular_verb"):',
    '- Incluye "forms": { "base", "past", "participle" }.',
    '- Incluye "tenseExamples": { "baseEn", "baseEs", "pastEn", "pastEs", "participleEn", "participleEs" } con una oración corta y natural (nivel ' + level + ', máximo 120 caracteres cada una) aplicada a su profesión/rutina usando el verbo en PRESENTE (base), PASADO (past) y PARTICIPIO (ej. "I have ..." o voz pasiva).',
    '- Para "noun", pon "forms": null y "tenseExamples": null, usando "exampleContext" y "exampleTranslation".',
    '',
    'IMPORTANTE PARA PRONOMBRES Y VARIEDAD:',
    '- NO uses solo primera persona ("I"). Alterna los ejemplos y las 5 oraciones cotidianas usando TODOS los pronombres: I, you, he, she, it, we, they (incluyendo tercera persona singular con -s en presente, ej. "He checks the oil", "She runs the query", "They washed the dishes", "It works well").',
    '',
    'PARTE 2 — 5 ORACIONES COTIDIANAS DIARIAS ("sentences", exactamente ' + sentenceCount + ' oraciones):',
    '- Crea ' + sentenceCount + ' oraciones completas y súper útiles de la vida cotidiana y su rutina usando diferentes personas (I, you, he, she, we, they), máximo 90 caracteres en "english".',
    '- Cada oración incluye: "english", "spanish", "phonetic", "situation" (ej. "En casa", "En el trabajo", "Comida"), "exampleContext" (variación o mini diálogo en inglés) y "exampleTranslation" (traducción al español).',
    '',
    'PARTE 2B — CONSEJOS DE GRAMÁTICA DE ESTA LECCIÓN ("grammarTips", exactamente 3 consejos):',
    '- Da 3 consejos prácticos de gramática inglesa muy útiles para hispanohablantes (ej. "night siempre va con at -> at night, error común decir in night"; "he/she/it llevan -s en presente"; "preposiciones in/on/at"; uso de auxiliares do/does/did).',
    '- Cada consejo tiene: "titleEs" (título corto), "ruleEs" (explicación clara de 1-2 frases en español), "wrongExample" (error típico, ej. "in night"), "rightExample" (forma correcta, ej. "at night").',
    '',
    'PARTE 3 — RECOMENDACIÓN DE INMERSIÓN ("mediaRecommendations") PARA ESTA LECCIÓN:',
    '- "song": recomienda 1 canción REAL y conocida en inglés adecuada para nivel ' + level + ' (ritmo claro, buena pronunciación): incluye "title", "artist", "reasonEs" (por qué ayuda hoy), "keyLyricEn" (1 frase famosa de la letra en inglés) y "keyLyricEs" (traducción al español).',
    '- "watchOrListen": recomienda 1 podcast, canal/video de YouTube o serie de TV REAL adecuada para nivel ' + level + ': incluye "title", "format" ("Serie de TV" | "Podcast" | "Video de YouTube"), "platform" (ej. "YouTube", "Netflix", "Spotify"), "reasonEs" (por qué conviene para su nivel/intereses) y "studyTipEs" (consejo práctico de cómo verlo/escucharlo).',
    '',
    'REGLA OBLIGATORIA DE PRONUNCIACIÓN ("phonetic") — SOLO ALFABETO ESPAÑOL (COMO SE LEE EN ESPAÑOL):',
    '- PROHIBIDO usar símbolos fonéticos IPA o barras diagonales (NUNCA uses /, ə, ʌ, θ, ʃ, ŋ, ɪ, ɛ, ʊ, ʒ, æ).',
    '- Escribe ÚNICAMENTE con letras normales del alfabeto español (a-z, á, é, í, ó, ú, ñ) tal como un hispanohablante lo leería en voz alta:',
    '  * Ejemplo: "good" -> "gud"',
    '  * Ejemplo: "water" -> "uó-ter"',
    '  * Ejemplo: "engine" -> "én-yin"',
    '  * Ejemplo: "check" -> "chek | chekt | chekt"',
    '  * Ejemplo: "write" -> "rait | rout | rí-ten"',
    '  * Ejemplo: "I am going to wash the dishes" -> "ai am góu-in tu uosh de dí-shes"',
    '- Para VERBOS ("irregular_verb" y "regular_verb"): escribe las 3 pronunciaciones en español separadas por " | " en orden "base | past | participle" (máximo 90 caracteres).',
    '- Para SUSTANTIVOS ("noun"): escribe solo la pronunciación en español (máximo 90 caracteres).',
    '- Para las 5 ORACIONES COTIDIANAS ("sentences"): escribe en "phonetic" la pronunciación completa de la oración usando solo alfabeto español (máximo 95 caracteres).',
    '',
    'REGLAS ESTRICTAS:',
    '1. PROHIBIDO REPETIR cualquiera de estas palabras o frases ya aprendidas:',
    excludeBlock,
    '2. En "word", escribe la palabra base en inglés sin "to", "a" ni "the".',
    '3. Devuelve ÚNICAMENTE JSON válido según el esquema.',
  ].join('\n');

  var schema = {
    type: 'OBJECT',
    properties: {
      lessonTitle: { type: 'STRING' },
      words: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            word: { type: 'STRING' },
            type: { type: 'STRING', enum: ['irregular_verb', 'regular_verb', 'noun', 'expression'] },
            forms: {
              type: 'OBJECT',
              nullable: true,
              properties: {
                base: { type: 'STRING' },
                past: { type: 'STRING' },
                participle: { type: 'STRING' },
              },
              required: ['base', 'past', 'participle'],
            },
            tenseExamples: {
              type: 'OBJECT',
              nullable: true,
              properties: {
                baseEn: { type: 'STRING' },
                baseEs: { type: 'STRING' },
                pastEn: { type: 'STRING' },
                pastEs: { type: 'STRING' },
                participleEn: { type: 'STRING' },
                participleEs: { type: 'STRING' },
              },
              required: ['baseEn', 'baseEs', 'pastEn', 'pastEs', 'participleEn', 'participleEs'],
            },
            translation: { type: 'STRING' },
            phonetic: { type: 'STRING' },
            exampleContext: { type: 'STRING' },
            exampleTranslation: { type: 'STRING' },
          },
          required: [
            'word',
            'type',
            'forms',
            'tenseExamples',
            'translation',
            'phonetic',
            'exampleContext',
            'exampleTranslation',
          ],
        },
      },
      sentences: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            english: { type: 'STRING' },
            spanish: { type: 'STRING' },
            phonetic: { type: 'STRING' },
            situation: { type: 'STRING' },
            exampleContext: { type: 'STRING' },
            exampleTranslation: { type: 'STRING' },
          },
          required: ['english', 'spanish', 'phonetic', 'situation', 'exampleContext', 'exampleTranslation'],
        },
      },
      grammarTips: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            titleEs: { type: 'STRING' },
            ruleEs: { type: 'STRING' },
            wrongExample: { type: 'STRING' },
            rightExample: { type: 'STRING' },
          },
          required: ['titleEs', 'ruleEs', 'wrongExample', 'rightExample'],
        },
      },
      mediaRecommendations: {
        type: 'OBJECT',
        properties: {
          song: {
            type: 'OBJECT',
            properties: {
              title: { type: 'STRING' },
              artist: { type: 'STRING' },
              reasonEs: { type: 'STRING' },
              keyLyricEn: { type: 'STRING' },
              keyLyricEs: { type: 'STRING' },
            },
            required: ['title', 'artist', 'reasonEs', 'keyLyricEn', 'keyLyricEs'],
          },
          watchOrListen: {
            type: 'OBJECT',
            properties: {
              title: { type: 'STRING' },
              format: { type: 'STRING' },
              platform: { type: 'STRING' },
              reasonEs: { type: 'STRING' },
              studyTipEs: { type: 'STRING' },
            },
            required: ['title', 'format', 'platform', 'reasonEs', 'studyTipEs'],
          },
        },
        required: ['song', 'watchOrListen'],
      },
    },
    required: ['lessonTitle', 'words', 'sentences', 'grammarTips', 'mediaRecommendations'],
  };

  var parsed = callGeminiJson(apiKey, model, prompt, schema, 0.7);
  var rawWords = Array.isArray(parsed.words) ? parsed.words : [];
  var rawSentences = Array.isArray(parsed.sentences) ? parsed.sentences : [];

  var filteredWords = rawWords.filter(function (item) {
    var wordKey = String(item.word || '').trim().toLowerCase();
    var idKey = normalizeId(wordKey);
    return wordKey && !excludeMap[wordKey] && !excludeMap[idKey];
  });

  var filteredSentences = rawSentences.filter(function (item) {
    var engKey = String(item.english || '').trim().toLowerCase();
    var idKey = normalizeId(engKey);
    return engKey && !excludeMap[engKey] && !excludeMap[idKey];
  });

  return buildJsonResponse({
    ok: true,
    lessonTitle: String(parsed.lessonTitle || 'Lección diaria personalizada').trim(),
    words: filteredWords,
    sentences: filteredSentences,
    grammarTips: Array.isArray(parsed.grammarTips) ? parsed.grammarTips : [],
    mediaRecommendations: parsed.mediaRecommendations || null,
  });
}

/**
 * 2. Roleplay guiado de 4 participaciones IA + 4 participaciones del usuario según la lección.
 */
function handleRoleplayTurn(apiKey, model, payload) {
  var profile = payload.profile || {};
  var level = String(profile.englishLevel || 'A1').trim();
  var name = String(profile.name || 'Estudiante').trim();
  var lessonWords = Array.isArray(payload.lessonWords) ? payload.lessonWords.slice(0, 15) : [];
  var history = Array.isArray(payload.history) ? payload.history : [];
  var userTurnNumber = clampInt(payload.userTurnNumber, 0, 4, 0);
  var isFinished = userTurnNumber >= 4;

  var historyText =
    history.length > 0
      ? history
          .map(function (m) {
            return (m.role === 'ai' ? 'AI' : name) + ': ' + String(m.text || '');
          })
          .join('\n')
      : '(Inicio del roleplay — la IA inicia la conversación con su participación 1 de 4)';

  var prompt = [
    'Eres un compañero de conversación amable haciendo un JUEGO DE ROLES (Roleplay) en inglés para ' + name + ' (nivel ' + level + ').',
    'Vocabulario y oraciones de la lección actual a practicar: ' + (lessonWords.join(', ') || 'conversación diaria básica'),
    'Historial hasta ahora:',
    historyText,
    '',
    isFinished
      ? 'El estudiante acaba de completar su 4ta y última participación (4/4). Cierra el roleplay de forma amigable con un feedback final en ESPAÑOL: destaca aciertos, corrige suavemente errores si hubo, da una calificación sobre 100, y devuelve en "mistakes" los errores concretos cometidos por el estudiante durante el roleplay (si hubo) para convertirlos en tarjetas de repaso.'
      : 'Es el turno de la IA (participación ' + (userTurnNumber + 1) + ' de 4). Responde en inglés natural de nivel ' + level + ' (1 o 2 frases cortas), intentando incluir alguna palabra de la lección y haciendo una pregunta clara para que el estudiante responda. Incluye también la traducción al español, un tip breve si hubo algo que corregir del mensaje anterior (o cadena vacía al inicio), una sugerencia corta de respuesta en inglés, y en "mistakes" cualquier error gramatical del último mensaje del estudiante (vacío si estuvo bien).',
  ].join('\n');

  var schema = {
    type: 'OBJECT',
    properties: {
      scenarioTitle: { type: 'STRING' },
      aiMessageEn: { type: 'STRING' },
      aiMessageEs: { type: 'STRING' },
      correctionEs: { type: 'STRING' },
      suggestedReplyEn: { type: 'STRING' },
      isFinished: { type: 'BOOLEAN' },
      finalScore: { type: 'INTEGER' },
      finalFeedbackEs: { type: 'STRING' },
      mistakes: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            original: { type: 'STRING' },
            correction: { type: 'STRING' },
            explanationEs: { type: 'STRING' },
            phoneticEs: { type: 'STRING' },
          },
          required: ['original', 'correction', 'explanationEs', 'phoneticEs'],
        },
      },
    },
    required: [
      'scenarioTitle',
      'aiMessageEn',
      'aiMessageEs',
      'correctionEs',
      'suggestedReplyEn',
      'isFinished',
      'finalScore',
      'finalFeedbackEs',
      'mistakes',
    ],
  };

  var parsed = callGeminiJson(apiKey, model, prompt, schema, 0.75);
  parsed.isFinished = isFinished;

  return buildJsonResponse({
    ok: true,
    roleplay: parsed,
  });
}

/**
 * 3. Genera un examen interactivo de 5 preguntas basado en la lección actual.
 */
function handleGenerateExam(apiKey, model, payload) {
  var profile = payload.profile || {};
  var level = String(profile.englishLevel || 'A1').trim();
  var lessonItems = Array.isArray(payload.lessonItems) ? payload.lessonItems.slice(0, 15) : [];

  var itemsSummary = lessonItems
    .map(function (it) {
      var formsStr = it.forms
        ? ' (' + it.forms.base + ' / ' + it.forms.past + ' / ' + it.forms.participle + ')'
        : '';
      return '- ' + it.word + formsStr + ' = ' + it.translation;
    })
    .join('\n');

  var prompt = [
    'Eres un profesor de inglés creando un EXAMEN CORTO DE 5 PREGUNTAS (nivel ' + level + ') basado estrictamente en esta lección:',
    itemsSummary || '- Vocabulario básico cotidiano',
    '',
    'Crea exactamente 5 preguntas variadas de opción múltiple (4 opciones cada una):',
    '- Mezcla: significado en español, completar la oración en pasado o participio, elegir la oración correcta en inglés, y comprensión auditiva (incluye "audioText" en inglés cuando la pregunta sea de escuchar o pronunciar, si no cadena vacía).',
    '- "correctIndex" es el índice (0, 1, 2 o 3) de la opción correcta.',
    '- "explanationEs" explica brevemente en español por qué esa es la respuesta correcta.',
  ].join('\n');

  var schema = {
    type: 'OBJECT',
    properties: {
      examTitle: { type: 'STRING' },
      questions: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            questionEs: { type: 'STRING' },
            audioText: { type: 'STRING' },
            options: {
              type: 'ARRAY',
              items: { type: 'STRING' },
            },
            correctIndex: { type: 'INTEGER' },
            explanationEs: { type: 'STRING' },
          },
          required: ['questionEs', 'audioText', 'options', 'correctIndex', 'explanationEs'],
        },
      },
    },
    required: ['examTitle', 'questions'],
  };

  var parsed = callGeminiJson(apiKey, model, prompt, schema, 0.5);

  return buildJsonResponse({
    ok: true,
    exam: {
      examTitle: String(parsed.examTitle || 'Examen de la lección').trim(),
      questions: Array.isArray(parsed.questions) ? parsed.questions.slice(0, 5) : [],
    },
  });
}

/**
 * 4. Sección "¿Cómo se dice?": traduce cualquier idea en español al inglés más natural posible.
 */
function handleHowToSay(apiKey, model, payload) {
  var profile = payload.profile || {};
  var level = String(profile.englishLevel || 'A1').trim();
  var queryEs = String(payload.queryEs || '').trim();

  if (!queryEs) {
    return buildJsonResponse({ ok: false, error: 'Escribe en español qué quieres saber cómo se dice.' });
  }

  var prompt = [
    'Eres un profesor nativo de inglés estadounidense que ayuda a un hispanohablante (nivel ' + level + ').',
    'El estudiante pregunta: "¿Cómo se dice esto de la forma más natural posible en inglés?"',
    'Frase o situación del estudiante: "' + queryEs + '"',
    '',
    'Responde con JSON estricto:',
    '- "naturalEn": la forma MÁS natural y cotidiana que usaría un nativo hoy en día (máximo 95 caracteres).',
    '- "phonetic": pronunciación escrita ÚNICAMENTE con letras normales del alfabeto español tal como se lee en español (PROHIBIDO usar símbolos IPA o barras /, ej. "good" -> "gud", "I\'m going to wash the dishes" -> "aim góu-in tu uosh de dí-shes", máximo 95 caracteres).',
    '- "pronunciationTipEs": consejo práctico de pronunciación en español (1 frase corta explicando sonidos difíciles o cómo unir las palabras como un nativo).',
    '- "alternativeEn": una segunda opción natural (ej. más casual o más formal).',
    '- "alternativeNoteEs": breve etiqueta de cuándo usar la alternativa (ej. "Más casual con amigos" o "Más cortés").',
    '- "explanationEs": explicación corta y clara en español (1-2 frases) de por qué se dice así y algún truco práctico.',
    '- "exampleDialogueEn": un mini ejemplo natural en inglés usando la frase.',
    '- "exampleDialogueEs": traducción al español del mini ejemplo.',
  ].join('\n');

  var schema = {
    type: 'OBJECT',
    properties: {
      naturalEn: { type: 'STRING' },
      phonetic: { type: 'STRING' },
      pronunciationTipEs: { type: 'STRING' },
      alternativeEn: { type: 'STRING' },
      alternativeNoteEs: { type: 'STRING' },
      explanationEs: { type: 'STRING' },
      exampleDialogueEn: { type: 'STRING' },
      exampleDialogueEs: { type: 'STRING' },
    },
    required: [
      'naturalEn',
      'phonetic',
      'pronunciationTipEs',
      'alternativeEn',
      'alternativeNoteEs',
      'explanationEs',
      'exampleDialogueEn',
      'exampleDialogueEs',
    ],
  };

  var parsed = callGeminiJson(apiKey, model, prompt, schema, 0.6);

  return buildJsonResponse({
    ok: true,
    answer: parsed,
  });
}

/**
 * 5. Recomienda canción y/o serie/película/podcast según nivel e intereses/géneros.
 *    Soporta payload.mode: "both" | "song" | "series"
 */
function handleRecommendMedia(apiKey, model, payload) {
  var profile = payload.profile || {};
  var level = String(profile.englishLevel || 'A1').trim();
  var professions =
    Array.isArray(profile.professions) && profile.professions.length > 0
      ? profile.professions.join(', ')
      : 'Intereses generales';
  var genres = Array.isArray(payload.favoriteGenres) && payload.favoriteGenres.length > 0
    ? payload.favoriteGenres.join(', ')
    : 'Aventura, Comedia, Ciencia Ficción';
  var lessonWords = Array.isArray(payload.lessonWords) ? payload.lessonWords.slice(0, 10) : [];
  var excludeTitles = Array.isArray(payload.excludeTitles) ? payload.excludeTitles.slice(0, 30) : [];
  var mode = String(payload.mode || 'both').trim();

  var prompt = [
    'Eres un tutor de inglés experto en aprendizaje por inmersión para hispanohablantes (nivel EXACTO: ' + level + ').',
    'Intereses/profesiones del estudiante: ' + professions,
    'Géneros favoritos de libros/películas/series: ' + genres,
    'Vocabulario reciente: ' + (lessonWords.join(', ') || 'inglés cotidiano'),
    excludeTitles.length > 0 ? 'PROHIBIDO repetir estos títulos ya vistos/recomendados: ' + excludeTitles.join(', ') : '',
    '',
    'Modo solicitado: ' + mode + ' ("song" | "series" | "video" | "both")',
    '1. "song": 1 canción REAL y conocida en inglés con pronunciación clara y velocidad adecuada para nivel ' + level + ' ("title", "artist", "reasonEs", "keyLyricEn", "keyLyricEs").',
    '2. "watchOrListen": 1 Serie de TV o Película REAL en inglés que encaje con los géneros favoritos (' + genres + ') y sea 100% comprensible para nivel ' + level + ' ("title", "format": "Serie de TV" | "Película", "platform": ej. "Netflix", "HBO Max", "Disney+", "Prime Video", "Apple TV+", "YouTube", "reasonEs", "studyTipEs").',
    '3. "shortVideo": 1 video corto de YouTube o episodio de podcast en YouTube de MÁXIMO 10 MINUTOS (REAL y educativo/entretenido para nivel ' + level + ', ej. BBC Learning English 6 Minute English, English with Lucy, TED-Ed, StoryLearning, Easy English): incluye "title", "channel", "durationEs" (ej. "6 min" o "8 min"), "searchQuery" (términos exactos para encontrarlo en YouTube), "reasonEs" y "studyTipEs".',
  ].join('\n');

  var schema = {
    type: 'OBJECT',
    properties: {
      song: {
        type: 'OBJECT',
        properties: {
          title: { type: 'STRING' },
          artist: { type: 'STRING' },
          reasonEs: { type: 'STRING' },
          keyLyricEn: { type: 'STRING' },
          keyLyricEs: { type: 'STRING' },
        },
        required: ['title', 'artist', 'reasonEs', 'keyLyricEn', 'keyLyricEs'],
      },
      watchOrListen: {
        type: 'OBJECT',
        properties: {
          title: { type: 'STRING' },
          format: { type: 'STRING' },
          platform: { type: 'STRING' },
          reasonEs: { type: 'STRING' },
          studyTipEs: { type: 'STRING' },
        },
        required: ['title', 'format', 'platform', 'reasonEs', 'studyTipEs'],
      },
      shortVideo: {
        type: 'OBJECT',
        properties: {
          title: { type: 'STRING' },
          channel: { type: 'STRING' },
          durationEs: { type: 'STRING' },
          searchQuery: { type: 'STRING' },
          reasonEs: { type: 'STRING' },
          studyTipEs: { type: 'STRING' },
        },
        required: ['title', 'channel', 'durationEs', 'searchQuery', 'reasonEs', 'studyTipEs'],
      },
    },
    required: ['song', 'watchOrListen', 'shortVideo'],
  };

  var parsed = callGeminiJson(apiKey, model, prompt, schema, 0.85);
  return buildJsonResponse({
    ok: true,
    mediaRecommendations: parsed,
  });
}

/**
 * 6. Genera un tema práctico de monólogo escrito en inglés adaptado al nivel y lección.
 */
function handleGenerateMonologuePrompt(apiKey, model, payload) {
  var profile = payload.profile || {};
  var level = String(profile.englishLevel || 'A1').trim();
  var professions =
    Array.isArray(profile.professions) && profile.professions.length > 0
      ? profile.professions.join(', ')
      : 'Vida cotidiana';
  var routine = String(profile.dailyRoutine || 'Rutina cotidiana').trim();
  var lessonWords = Array.isArray(payload.lessonWords) ? payload.lessonWords.slice(0, 10) : [];

  var prompt = [
    'Eres un profesor cercano de inglés para hispanohablantes (nivel ' + level + ').',
    'Propón UN tema práctico y entretenido para que el estudiante escriba un MONÓLOGO CORTO EN INGLÉS (entre 3 y 6 oraciones).',
    '- Profesiones / intereses: ' + professions,
    '- Rutina: ' + routine,
    '- Palabras recientes para practicar (incluye 3 o 4 como sugerencia): ' + (lessonWords.join(', ') || 'vocabulario diario'),
    '',
    'Devuelve JSON estricto con:',
    '- "titleEs": título atractivo del monólogo en español.',
    '- "instructionsEs": consigna clara en español explicando sobre qué escribir (3-6 oraciones en inglés).',
    '- "suggestedWords": arreglo de 4 palabras o frases cortas en inglés sugeridas para usar.',
    '- "starterEn": una frase de inicio opcional en inglés para ayudarle a arrancar (ej. "Today I...").',
  ].join('\n');

  var schema = {
    type: 'OBJECT',
    properties: {
      titleEs: { type: 'STRING' },
      instructionsEs: { type: 'STRING' },
      suggestedWords: { type: 'ARRAY', items: { type: 'STRING' } },
      starterEn: { type: 'STRING' },
    },
    required: ['titleEs', 'instructionsEs', 'suggestedWords', 'starterEn'],
  };

  var parsed = callGeminiJson(apiKey, model, prompt, schema, 0.85);
  return buildJsonResponse({
    ok: true,
    monologuePrompt: parsed,
  });
}

/**
 * 7. Califica la gramática, vocabulario y naturalidad del monólogo escrito por el usuario.
 */
function handleGradeMonologue(apiKey, model, payload) {
  var profile = payload.profile || {};
  var level = String(profile.englishLevel || 'A1').trim();
  var topic = String(payload.topic || 'Monólogo libre').trim();
  var userTextEn = String(payload.userTextEn || '').trim();

  if (!userTextEn) {
    return buildJsonResponse({ ok: false, error: 'Escribe tu monólogo en inglés antes de calificarlo.' });
  }

  var prompt = [
    'Eres un profesor paciente y experto en gramática inglesa evaluando el monólogo de un estudiante hispanohablante (nivel ' + level + ').',
    'Tema del monólogo: ' + topic,
    'Texto escrito por el estudiante:',
    '"""',
    userTextEn,
    '"""',
    '',
    'Evalúa con amabilidad y claridad en JSON estricto:',
    '- "score": puntaje entero de 0 a 100 según gramática, coherencia y nivel ' + level + '.',
    '- "correctedTextEn": versión corregida y natural en inglés del monólogo completo del estudiante.',
    '- "strengthsEs": qué hizo bien el estudiante (1-2 frases en español).',
    '- "mistakes": arreglo de errores concretos encontrados (puede estar vacío si está perfecto). Cada error tiene: "original" (fragmento con error), "correction" (forma correcta en inglés, máximo 90 caracteres), "explanationEs" (explicación clara y sencilla en español) y "phoneticEs" (pronunciación de la corrección usando SOLO alfabeto español, sin IPA).',
    '- "tipEs": 1 consejo práctico de gramática para mejorar su próximo monólogo.',
  ].join('\n');

  var schema = {
    type: 'OBJECT',
    properties: {
      score: { type: 'INTEGER' },
      correctedTextEn: { type: 'STRING' },
      strengthsEs: { type: 'STRING' },
      mistakes: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            original: { type: 'STRING' },
            correction: { type: 'STRING' },
            explanationEs: { type: 'STRING' },
            phoneticEs: { type: 'STRING' },
          },
          required: ['original', 'correction', 'explanationEs', 'phoneticEs'],
        },
      },
      tipEs: { type: 'STRING' },
    },
    required: ['score', 'correctedTextEn', 'strengthsEs', 'mistakes', 'tipEs'],
  };

  var parsed = callGeminiJson(apiKey, model, prompt, schema, 0.4);
  return buildJsonResponse({
    ok: true,
    evaluation: parsed,
  });
}

/**
 * 8. Genera una pequeña lectura (fragmento de historia) según géneros favoritos y nivel.
 */
function handleGenerateReading(apiKey, model, payload) {
  var profile = payload.profile || {};
  var level = String(profile.englishLevel || 'A1').trim();
  var genres =
    Array.isArray(payload.favoriteGenres) && payload.favoriteGenres.length > 0
      ? payload.favoriteGenres.join(', ')
      : 'Aventura, Misterio, Ciencia Ficción';
  var lessonWords = Array.isArray(payload.lessonWords) ? payload.lessonWords.slice(0, 8) : [];

  var prompt = [
    'Eres un escritor de micro-historias educativas en inglés para estudiantes hispanohablantes de nivel ' + level + '.',
    'Géneros favoritos del lector: ' + genres,
    lessonWords.length > 0 ? 'Si encaja de forma natural, incluye 2 o 3 de estas palabras: ' + lessonWords.join(', ') : '',
    '',
    'Escribe un fragmento entretenido de una historia corta en inglés (exactamente 3 párrafos cortos de 2-3 frases cada uno, vocabulario natural y claro para nivel ' + level + ').',
    'Devuelve JSON estricto con:',
    '- "titleEn": título atractivo en inglés.',
    '- "titleEs": título en español.',
    '- "genreEs": el género elegido (ej. "Ciencia Ficción", "Misterio").',
    '- "paragraphs": arreglo de 3 objetos { "en": párrafo en inglés, "es": traducción natural al español }.',
    '- "glossary": arreglo de las 12-18 palabras clave más útiles del texto con { "word": palabra exacta en minúsculas, "translationEs": traducción corta al español, "phoneticEs": pronunciación ÚNICAMENTE con alfabeto español (PROHIBIDO IPA o barras /, ej. "good" -> "gud") }.',
  ].join('\n');

  var schema = {
    type: 'OBJECT',
    properties: {
      titleEn: { type: 'STRING' },
      titleEs: { type: 'STRING' },
      genreEs: { type: 'STRING' },
      paragraphs: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            en: { type: 'STRING' },
            es: { type: 'STRING' },
          },
          required: ['en', 'es'],
        },
      },
      glossary: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            word: { type: 'STRING' },
            translationEs: { type: 'STRING' },
            phoneticEs: { type: 'STRING' },
          },
          required: ['word', 'translationEs', 'phoneticEs'],
        },
      },
    },
    required: ['titleEn', 'titleEs', 'genreEs', 'paragraphs', 'glossary'],
  };

  var parsed = callGeminiJson(apiKey, model, prompt, schema, 0.85);
  return buildJsonResponse({
    ok: true,
    reading: parsed,
  });
}

/**
 * 9. Diccionario rápido al pasar/tocar cualquier palabra en inglés.
 */
function handleLookupWord(apiKey, model, payload) {
  var word = String(payload.word || '').trim().slice(0, 60);
  if (!word) {
    return buildJsonResponse({ ok: false, error: 'Palabra vacía.' });
  }

  var prompt = [
    'Traduce al español la palabra inglesa "' + word + '" y escribe su pronunciación usando SOLO letras normales del alfabeto español (PROHIBIDO IPA o barras /, ej. "good" -> "gud", "engine" -> "én-yin").',
    'Devuelve JSON estricto con "word", "translationEs" (breve, 1-4 palabras) y "phoneticEs".',
  ].join('\n');

  var schema = {
    type: 'OBJECT',
    properties: {
      word: { type: 'STRING' },
      translationEs: { type: 'STRING' },
      phoneticEs: { type: 'STRING' },
    },
    required: ['word', 'translationEs', 'phoneticEs'],
  };

  var parsed = callGeminiJson(apiKey, model, prompt, schema, 0.2);
  return buildJsonResponse({
    ok: true,
    entry: parsed,
  });
}

function callGeminiJson(apiKey, model, promptText, responseSchema, temperature) {
  var url =
    'https://generativelanguage.googleapis.com/v1beta/models/' +
    encodeURIComponent(model) +
    ':generateContent?key=' +
    encodeURIComponent(apiKey);

  var requestBody = {
    contents: [{ role: 'user', parts: [{ text: promptText }] }],
    generationConfig: {
      temperature: typeof temperature === 'number' ? temperature : 0.7,
      responseMimeType: 'application/json',
      responseSchema: responseSchema,
    },
  };

  var maxAttempts = 3;
  var statusCode = 0;
  var responseText = '';

  for (var attempt = 1; attempt <= maxAttempts; attempt++) {
    var response = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(requestBody),
      muteHttpExceptions: true,
    });

    statusCode = response.getResponseCode();
    responseText = response.getContentText();

    if (statusCode >= 200 && statusCode < 300) {
      break;
    }

    // Reintento automático ante picos temporales de demanda (503/500)
    if ((statusCode === 503 || statusCode === 500) && attempt < maxAttempts) {
      Utilities.sleep(attempt * 1500);
      continue;
    }

    if (statusCode === 503) {
      throw new Error(
        'Google Gemini tiene un pico temporal de demanda (503). No es falta de cuota; espera 10 segundos y vuelve a intentar.'
      );
    }
    if (statusCode === 429) {
      throw new Error(
        'Límite temporal de peticiones por minuto alcanzado (429). Espera 1 minuto y vuelve a intentar.'
      );
    }
    throw new Error('Gemini API error HTTP ' + statusCode + ': ' + responseText.slice(0, 300));
  }

  var apiJson = JSON.parse(responseText);
  var candidateText =
    apiJson &&
    apiJson.candidates &&
    apiJson.candidates[0] &&
    apiJson.candidates[0].content &&
    apiJson.candidates[0].content.parts &&
    apiJson.candidates[0].content.parts[0] &&
    apiJson.candidates[0].content.parts[0].text;

  if (!candidateText) {
    throw new Error('Gemini no devolvió contenido utilizable.');
  }

  return JSON.parse(candidateText);
}

function buildJsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function normalizeId(str) {
  return String(str || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_-]/g, '');
}

function clampInt(value, min, max, fallback) {
  var n = parseInt(value, 10);
  if (isNaN(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}
