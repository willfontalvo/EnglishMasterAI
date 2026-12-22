/**
 * Proxy Seguro en Google Apps Script para Vocabulario Diario IA (Costo $0).
 *
 * CONFIGURACIÓN EN GOOGLE APPS SCRIPT:
 * 1. Ve a Configuración del proyecto -> Propiedades de la secuencia de comandos (Script Properties).
 * 2. Agrega las siguientes propiedades:
 *    - GEMINI_API_KEY : Tu clave de API de Google AI Studio.
 *    - ALLOWED_EMAILS : Los 2 correos autorizados separados por coma (ej. correo1@gmail.com,correo2@gmail.com).
 *    - GEMINI_MODEL   : (Opcional) Por defecto usa "gemini-3.5-flash-lite".
 * 3. Implementa como Aplicación Web:
 *    - Ejecutar como: Yo (tu cuenta de Google).
 *    - Quién tiene acceso: Cualquier usuario.
 *
 * NOTA CORS PARA GITHUB PAGES:
 * Google Apps Script sirve las respuestas de ContentService con cabeceras CORS válidas
 * cuando el frontend envía el POST con `Content-Type: text/plain;charset=utf-8`
 * (petición CORS simple sin preflight OPTIONS).
 */

var DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
var MAX_WORDS_PER_REQUEST = 15;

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
 * Endpoint POST principal: valida correo autorizado y solicita vocabulario JSON a Gemini.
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

    // 1. Validación estricta de lista blanca de correos (solo los 2 usuarios permitidos)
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

    // 2. Validación de perfil y meta diaria
    var profile = payload.profile || {};
    var dailyGoal = profile.dailyGoal || {};
    var irregularVerbs = clampInt(dailyGoal.irregularVerbs, 0, 10, 2);
    var regularVerbs = clampInt(dailyGoal.regularVerbs, 0, 10, 1);
    var nouns = clampInt(dailyGoal.nouns, 0, 10, 2);
    var totalRequested = irregularVerbs + regularVerbs + nouns;

    if (totalRequested <= 0) {
      return buildJsonResponse({
        ok: false,
        error: 'La meta diaria debe solicitar al menos 1 palabra.',
      });
    }

    if (totalRequested > MAX_WORDS_PER_REQUEST) {
      return buildJsonResponse({
        ok: false,
        error: 'La meta diaria supera el límite máximo permitido (' + MAX_WORDS_PER_REQUEST + ' palabras por solicitud).',
      });
    }

    // 3. Sanitizar lista de palabras ya aprendidas para garantizar cero repeticiones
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

    // 4. Construir prompt personalizado y llamar a Gemini API con Structured Outputs
    var prompt = buildPrompt(profile, {
      irregularVerbs: irregularVerbs,
      regularVerbs: regularVerbs,
      nouns: nouns,
      total: totalRequested,
    }, excludeList);

    var geminiWords = callGeminiStructured(apiKey, model, prompt);

    // 5. Filtro defensivo adicional en backend contra excludeWords
    var filteredWords = geminiWords.filter(function (item) {
      var wordKey = String(item.word || '').trim().toLowerCase();
      var idKey = wordKey.replace(/\s+/g, '_').replace(/[^a-z0-9_-]/g, '');
      return wordKey && !excludeMap[wordKey] && !excludeMap[idKey];
    });

    return buildJsonResponse({
      ok: true,
      words: filteredWords,
    });
  } catch (error) {
    return buildJsonResponse({
      ok: false,
      error: 'Error interno en el proxy: ' + (error && error.message ? error.message : String(error)),
    });
  }
}

/**
 * Construye el prompt adaptado al perfil, profesiones y rutina del usuario.
 */
function buildPrompt(profile, goal, excludeList) {
  var name = String(profile.name || 'Estudiante').trim();
  var level = String(profile.englishLevel || 'A1').trim();
  var professions = Array.isArray(profile.professions) && profile.professions.length > 0
    ? profile.professions.join(', ')
    : 'Uso diario general';
  var routine = String(profile.dailyRoutine || 'Rutina cotidiana laboral y personal').trim();

  var excludeBlock =
    excludeList.length > 0
      ? excludeList.join(', ')
      : '(ninguna todavía)';

  return [
    'Eres un profesor experto de inglés práctico para hispanohablantes.',
    'Genera vocabulario diario en inglés ALTAMENTE PERSONALIZADO para este estudiante:',
    '- Nombre: ' + name,
    '- Nivel actual de inglés (MCER): ' + level,
    '- Profesiones / áreas de interés: ' + professions,
    '- Rutina diaria real: ' + routine,
    '',
    'META EXACTA DE HOY (' + goal.total + ' palabras en total):',
    '- ' + goal.irregularVerbs + ' verbo(s) irregular(es) (type: "irregular_verb")',
    '- ' + goal.regularVerbs + ' verbo(s) regular(es) (type: "regular_verb")',
    '- ' + goal.nouns + ' sustantivo(s) práctico(s) o expresión(es) útil(es) (type: "noun" o "expression")',
    '',
    'REGLAS ESTRICTAS:',
    '1. PROHIBIDO REPETIR cualquiera de estas palabras ya aprendidas (ni sus variantes obvias):',
    excludeBlock,
    '2. Todas las palabras deben ser 100% útiles para su profesión, entorno técnico/laboral o rutina diaria, y apropiadas para nivel ' + level + '.',
    '3. En "word", escribe la palabra principal en inglés en forma base (sin artículos "to" ni "a/the").',
    '4. Si "type" es "irregular_verb" o "regular_verb", incluye obligatoriamente "forms" con { "base", "past", "participle" }.',
    '5. Si "type" es "noun" o "expression", establece "forms": null.',
    '6. Incluye pronunciación fonética aproximada en "phonetic" (ej. "/tʃek/" o IPA claro).',
    '7. En "exampleContext", escribe una oración natural en inglés (nivel ' + level + ') aplicada directamente a su oficio o rutina real.',
    '8. En "exampleTranslation", escribe la traducción natural al español de esa oración.',
    '9. Devuelve ÚNICAMENTE el JSON válido según el esquema configurado.',
  ].join('\n');
}

/**
 * Llama a la API REST de Gemini exigiendo Structured Outputs (application/json).
 */
function callGeminiStructured(apiKey, model, promptText) {
  var url =
    'https://generativelanguage.googleapis.com/v1beta/models/' +
    encodeURIComponent(model) +
    ':generateContent?key=' +
    encodeURIComponent(apiKey);

  var responseSchema = {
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
    },
    required: ['words'],
  };

  var requestBody = {
    contents: [
      {
        role: 'user',
        parts: [{ text: promptText }],
      },
    ],
    generationConfig: {
      temperature: 0.7,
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

  var parsed = JSON.parse(candidateText);
  if (!parsed || !Array.isArray(parsed.words)) {
    throw new Error('La respuesta estructurada de Gemini no contiene el arreglo "words".');
  }

  return parsed.words;
}

/**
 * Empaqueta la respuesta JSON estándar para Google Apps Script Web App.
 */
function buildJsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function clampInt(value, min, max, fallback) {
  var n = parseInt(value, 10);
  if (isNaN(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}
