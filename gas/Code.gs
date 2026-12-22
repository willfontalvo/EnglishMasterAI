/**
 * Proxy Seguro en Google Apps Script para Vocabulario Diario IA (Costo $0).
 *
 * CONFIGURACIÓN EN GOOGLE APPS SCRIPT:
 * 1. Configuración del proyecto -> Propiedades de la secuencia de comandos:
 *    - GEMINI_API_KEY : Tu clave de API de Google AI Studio.
 *    - ALLOWED_EMAILS : Los 2 correos autorizados separados por coma.
 *    - GEMINI_MODEL   : (Opcional) Por defecto usa "gemini-3.5-flash-lite".
 * 2. Acciones soportadas en POST:
 *    - action: "get_daily_questions"  -> Genera tema + 3 preguntas cotidianas en español.
 *    - action: "generate_vocabulary"  -> Genera palabras clave + sesión de oraciones cotidianas.
 */

var DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
var MAX_WORDS_PER_REQUEST = 15;
var DEFAULT_SENTENCE_COUNT = 4;

/**
 * Endpoint GET de comprobación de estado (health check).
 */
function doGet() {
  return buildJsonResponse({
    ok: true,
    service: 'vocabulario-diario-ia-proxy',
    status: 'online',
  });
}

/**
 * Endpoint POST principal: valida correo autorizado y enruta la acción solicitada.
 */
function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return buildJsonResponse({
        ok: false,
        error: 'Petición vacía. Se esperaba un cuerpo JSON.',
      });
    }

    var payload;
    try {
      payload = JSON.parse(e.postData.contents);
    } catch (parseErr) {
      return buildJsonResponse({
        ok: false,
        error: 'El cuerpo de la petición no es un JSON válido.',
      });
    }

    var props = PropertiesService.getScriptProperties();
    var apiKey = (props.getProperty('GEMINI_API_KEY') || '').trim();
    var allowedEmailsRaw = (props.getProperty('ALLOWED_EMAILS') || '').trim();
    var model = (props.getProperty('GEMINI_MODEL') || DEFAULT_GEMINI_MODEL).trim();

    if (!apiKey) {
      return buildJsonResponse({
        ok: false,
        error: 'Falta configurar GEMINI_API_KEY en PropertiesService de Apps Script.',
      });
    }

    if (!allowedEmailsRaw) {
      return buildJsonResponse({
        ok: false,
        error: 'Falta configurar ALLOWED_EMAILS en PropertiesService de Apps Script.',
      });
    }

    // 1. Validación estricta de lista blanca de correos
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

    if (action === 'get_daily_questions') {
      return handleDailyQuestions(apiKey, model, payload);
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
 * Acción 1: Genera un tema del día y 3 preguntas cotidianas en español
 * para que el usuario cuente su día y la IA cree vocabulario y oraciones a la medida.
 */
function handleDailyQuestions(apiKey, model, payload) {
  var profile = payload.profile || {};
  var name = String(profile.name || 'Estudiante').trim();
  var level = String(profile.englishLevel || 'A1').trim();
  var professions =
    Array.isArray(profile.professions) && profile.professions.length > 0
      ? profile.professions.join(', ')
      : 'Vida cotidiana';
  var routine = String(profile.dailyRoutine || 'Rutina diaria general').trim();
  var customTopic = String(payload.customTopic || '').trim();

  var promptLines = [
    'Eres un profesor cercano y conversacional de inglés para hispanohablantes.',
    'Vas a iniciar la sesión diaria de ' + name + ' (nivel ' + level + ').',
    '- Profesiones / intereses: ' + professions,
    '- Rutina habitual: ' + routine,
  ];

  if (customTopic) {
    promptLines.push('- Tema específico que el estudiante quiere practicar hoy: "' + customTopic + '"');
    promptLines.push(
      'Haz 3 preguntas cortas, naturales y cotidianas en ESPAÑOL enfocadas en ese tema específico para que el estudiante te cuente qué dice o qué hace en esas situaciones.'
    );
  } else {
    promptLines.push(
      'Propón un tema cotidiano variado para hoy (puede mezclar vida diaria en casa, comida, series/TV, diligencias, familia o su trabajo/rutina) y haz 3 preguntas cortas, naturales y específicas en ESPAÑOL.'
    );
    promptLines.push(
      'Ejemplos del estilo de preguntas que funcionan bien: "¿Qué serie, video o partido viste hoy y qué pasó?", "¿Qué almorzaste o qué te gustaría saber pedir en un restaurante?", "¿Qué hiciste en casa o en tu turno hoy (ej. lavar platos, cambiar de canal, pasar una ronda)?".'
    );
  }

  promptLines.push('Devuelve únicamente JSON válido con "topic" (título corto en español) y "questions" (arreglo exacto de 3 preguntas en español).');

  var schema = {
    type: 'OBJECT',
    properties: {
      topic: { type: 'STRING' },
      questions: {
        type: 'ARRAY',
        items: { type: 'STRING' },
      },
    },
    required: ['topic', 'questions'],
  };

  var parsed = callGeminiJson(apiKey, model, promptLines.join('\n'), schema, 0.85);
  var questions = Array.isArray(parsed.questions) ? parsed.questions.slice(0, 3) : [];

  return buildJsonResponse({
    ok: true,
    topic: String(parsed.topic || 'Tu día en inglés').trim(),
    questions: questions,
  });
}

/**
 * Acción 2: Genera vocabulario (palabras clave) + sesión de oraciones cotidianas
 * basadas en el perfil y en las respuestas del usuario.
 */
function handleGenerateVocabulary(apiKey, model, payload) {
  var profile = payload.profile || {};
  var dailyGoal = profile.dailyGoal || {};
  var irregularVerbs = clampInt(dailyGoal.irregularVerbs, 0, 10, 2);
  var regularVerbs = clampInt(dailyGoal.regularVerbs, 0, 10, 1);
  var nouns = clampInt(dailyGoal.nouns, 0, 10, 2);
  var totalRequested = irregularVerbs + regularVerbs + nouns;
  var sentenceCount = clampInt(payload.sentenceCount, 0, 6, DEFAULT_SENTENCE_COUNT);

  if (totalRequested <= 0 && sentenceCount <= 0) {
    return buildJsonResponse({
      ok: false,
      error: 'Debes solicitar al menos 1 palabra o 1 oración.',
    });
  }

  if (totalRequested > MAX_WORDS_PER_REQUEST) {
    return buildJsonResponse({
      ok: false,
      error: 'La meta diaria supera el límite máximo permitido (' + MAX_WORDS_PER_REQUEST + ' palabras por solicitud).',
    });
  }

  // Sanitizar lista de exclusión (palabras y oraciones ya guardadas)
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

  var prompt = buildVocabularyAndSentencesPrompt(
    profile,
    {
      irregularVerbs: irregularVerbs,
      regularVerbs: regularVerbs,
      nouns: nouns,
      total: totalRequested,
      sentenceCount: sentenceCount,
    },
    excludeList,
    payload.dailyContext || null
  );

  var schema = {
    type: 'OBJECT',
    properties: {
      words: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            word: { type: 'STRING' },
            type: {
              type: 'STRING',
              enum: ['irregular_verb', 'regular_verb', 'noun', 'expression'],
            },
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
            translation: { type: 'STRING' },
            phonetic: { type: 'STRING' },
            exampleContext: { type: 'STRING' },
            exampleTranslation: { type: 'STRING' },
          },
          required: [
            'word',
            'type',
            'forms',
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
          required: [
            'english',
            'spanish',
            'phonetic',
            'situation',
            'exampleContext',
            'exampleTranslation',
          ],
        },
      },
    },
    required: ['words', 'sentences'],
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
    words: filteredWords,
    sentences: filteredSentences,
  });
}

/**
 * Construye el prompt combinado de vocabulario + sesión de oraciones cotidianas.
 */
function buildVocabularyAndSentencesPrompt(profile, goal, excludeList, dailyContext) {
  var name = String(profile.name || 'Estudiante').trim();
  var level = String(profile.englishLevel || 'A1').trim();
  var professions =
    Array.isArray(profile.professions) && profile.professions.length > 0
      ? profile.professions.join(', ')
      : 'Uso diario general';
  var routine = String(profile.dailyRoutine || 'Rutina cotidiana laboral y personal').trim();

  var excludeBlock = excludeList.length > 0 ? excludeList.join(', ') : '(ninguna todavía)';

  var contextLines = [];
  if (dailyContext) {
    if (dailyContext.topic) {
      contextLines.push('- Tema elegido hoy: ' + String(dailyContext.topic).trim());
    }
    if (dailyContext.customTopic) {
      contextLines.push('- Pedido específico del estudiante hoy: "' + String(dailyContext.customTopic).trim() + '"');
    }
    if (Array.isArray(dailyContext.qa) && dailyContext.qa.length > 0) {
      contextLines.push('- Lo que contó el estudiante hoy en español:');
      for (var i = 0; i < dailyContext.qa.length; i++) {
        var qa = dailyContext.qa[i];
        if (qa && qa.answer && String(qa.answer).trim()) {
          contextLines.push('  * Pregunta: ' + String(qa.question || '').trim());
          contextLines.push('    Respuesta: "' + String(qa.answer).trim() + '"');
        }
      }
    }
  }

  var dailySection =
    contextLines.length > 0
      ? '\nCONVERSACIÓN DE HOY (PRIORIDAD MÁXIMA para elegir tanto las palabras como las oraciones):\n' +
        contextLines.join('\n')
      : '';

  return [
    'Eres un profesor experto de inglés práctico y conversacional para hispanohablantes.',
    'Genera la sesión diaria de inglés ALTAMENTE PERSONALIZADA para:',
    '- Nombre: ' + name,
    '- Nivel actual de inglés (MCER): ' + level,
    '- Profesiones / intereses: ' + professions,
    '- Rutina diaria real: ' + routine,
    dailySection,
    '',
    'PARTE 1 — VOCABULARIO CLAVE ("words", ' + goal.total + ' elementos en total):',
    '- ' + goal.irregularVerbs + ' verbo(s) irregular(es) (type: "irregular_verb")',
    '- ' + goal.regularVerbs + ' verbo(s) regular(es) (type: "regular_verb")',
    '- ' + goal.nouns + ' sustantivo(s) práctico(s) (type: "noun")',
    '',
    'PARTE 2 — SESIÓN DE ORACIONES COTIDIANAS ("sentences", ' + goal.sentenceCount + ' oraciones completas):',
    '- Crea ' + goal.sentenceCount + ' oraciones prácticas y naturales en inglés (nivel ' + level + ', máximo 90 caracteres en "english") basadas directamente en lo que el estudiante contó hoy o necesita decir en su vida diaria (ej. "I\'m going to wash the dishes", "Can I order lunch, please?", "I\'m going to change the channel", "I\'m doing my engine room round").',
    '- Cada oración debe incluir:',
    '  * "english": la oración útil y natural en inglés (máximo 90 caracteres).',
    '  * "spanish": traducción natural al español.',
    '  * "phonetic": pronunciación aproximada clara.',
    '  * "situation": etiqueta corta de situación (ej. "En casa", "Pidiendo comida", "En el trabajo").',
    '  * "exampleContext": un mini contexto o variación natural en inglés usando esa frase.',
    '  * "exampleTranslation": traducción al español del mini contexto + una nota breve de la estructura clave.',
    '',
    'REGLAS ESTRICTAS:',
    '1. PROHIBIDO REPETIR cualquiera de estas palabras o frases ya guardadas:',
    excludeBlock,
    '2. En "words", escribe "word" en forma base sin artículos ("to", "a", "the").',
    '3. Si "type" es "irregular_verb" o "regular_verb", incluye obligatoriamente "forms" con { "base", "past", "participle" }.',
    '4. Si "type" es "noun" o "expression", establece "forms": null.',
    '5. Devuelve ÚNICAMENTE JSON válido según el esquema configurado.',
  ].join('\n');
}

/**
 * Llama a la API REST de Gemini exigiendo Structured Outputs (application/json).
 */
function callGeminiJson(apiKey, model, promptText, responseSchema, temperature) {
  var url =
    'https://generativelanguage.googleapis.com/v1beta/models/' +
    encodeURIComponent(model) +
    ':generateContent?key=' +
    encodeURIComponent(apiKey);

  var requestBody = {
    contents: [
      {
        role: 'user',
        parts: [{ text: promptText }],
      },
    ],
    generationConfig: {
      temperature: typeof temperature === 'number' ? temperature : 0.7,
      responseMimeType: 'application/json',
      responseSchema: responseSchema,
    },
  };

  var response = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(requestBody),
    muteHttpExceptions: true,
  });

  var statusCode = response.getResponseCode();
  var responseText = response.getContentText();

  if (statusCode < 200 || statusCode >= 300) {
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
