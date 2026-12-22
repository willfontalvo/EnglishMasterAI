# Vocabulario Diario IA (Repetición Espaciada SM-2)

Aplicación web modular, *mobile-first* y de **costo \$0** para aprender inglés diario personalizado con IA (Google Gemini), diseñada para **2 usuarios independientes** con perfiles, profesiones y rutinas propias, repetición espaciada (**SM-2**) y **cero repetición de palabras**.

## Arquitectura (Costo \$0)

```
GitHub Pages (Frontend HTML5 + Tailwind + JS ES6)
   ├── Firebase Auth (Email/Password) & Cloud Firestore (Plan Spark)
   │      └── Aislamiento estricto por usuario en firestore.rules
   └── POST (text/plain) ──► Google Apps Script Proxy (gas/Code.gs)
                                ├── Valida ALLOWED_EMAILS (PropertiesService)
                                ├── Lee GEMINI_API_KEY (PropertiesService)
                                └── Llama a Gemini REST API (Structured Outputs JSON)
```

## Estructura del Proyecto

```text
vocabulario-diario-ia/
├── index.html              # Interfaz mobile-first (Login, Hoy, Repaso SM-2, Biblioteca, Perfil)
├── firestore.rules         # Reglas estrictas de seguridad por UID + validación de esquema
├── README.md               # Esta guía de despliegue
├── css/
│   └── styles.css          # Estilos complementarios, animaciones y barra móvil
├── js/
│   ├── firebase-config.js  # Credenciales públicas de Firebase + URL del proxy GAS
│   ├── auth.js             # Login, registro y cierre de sesión con Firebase Auth
│   ├── db.js               # CRUD Firestore, exclusión y doble verificación anti-duplicados
│   ├── sm2.js              # Algoritmo SuperMemo-2 (SM-2) y manejo de fechas locales
│   ├── api.js              # Cliente HTTP hacia Google Apps Script (sin preflight CORS)
│   └── ui.js               # Controlador de vistas, flashcards y Web Speech API (en-US)
└── gas/
    └── Code.gs             # Proxy seguro en Google Apps Script + Gemini Structured Outputs
```

---

## Paso 1: Configurar Firebase (Plan Spark gratuito)

1. Entra a [Firebase Console](https://console.firebase.google.com/) y crea un nuevo proyecto (no necesitas activar facturación; usa el **Plan Spark** gratuito).
2. **Activar Authentication:**
   - Ve a **Compilación → Authentication → Comenzar**.
   - En **Sign-in method**, habilita **Correo electrónico/contraseña** (*Email/Password*).
3. **Crear base de datos Cloud Firestore:**
   - Ve a **Compilación → Firestore Database → Crear base de datos**.
   - Elige la ubicación más cercana y crea la base en **modo de producción**.
4. **Publicar `firestore.rules`:**
   - En Firestore, abre la pestaña **Reglas** (*Rules*).
   - Copia todo el contenido de [`firestore.rules`](./firestore.rules), pégalo en el editor y pulsa **Publicar**.
5. **Obtener credenciales públicas del frontend:**
   - Ve a **Configuración del proyecto → Tus apps → Web (`</>`)**, registra la app y copia el objeto `firebaseConfig`.
   - Pégalo en `FIREBASE_CONFIG` dentro de [`js/firebase-config.js`](./js/firebase-config.js).

> **Seguridad:** Las claves de `firebaseConfig` son públicas por diseño. La protección real la aplican Firebase Auth y `firestore.rules` (ningún usuario puede leer o escribir datos de otro `uid`).

---

## Paso 2: Desplegar el Proxy Seguro en Google Apps Script (`Code.gs`)

Este proxy mantiene tu **API Key de Gemini 100% oculta** fuera de GitHub Pages y restringe el uso únicamente a los 2 correos autorizados.

1. Obtén tu API Key gratuita en [Google AI Studio](https://aistudio.google.com/app/apikey).
2. Entra a [Google Apps Script](https://script.google.com/) y crea un **Nuevo proyecto** (por ejemplo: `Vocabulario-IA-Proxy`).
3. Borra el contenido inicial de `Código.gs` y pega todo el contenido de [`gas/Code.gs`](./gas/Code.gs). Guarda el proyecto (`Ctrl+S`).
4. **Configurar `PropertiesService` (Propiedades de la secuencia de comandos):**
   - En el menú izquierdo, haz clic en **Configuración del proyecto** (ícono de engranaje).
   - Baja hasta **Propiedades de la secuencia de comandos** y haz clic en **Agregar propiedad de la secuencia de comandos**.
   - Agrega estas propiedades exactas:
     | Propiedad | Valor |
     | :--- | :--- |
     | `GEMINI_API_KEY` | Tu clave de API de Google AI Studio |
     | `ALLOWED_EMAILS` | `tu-correo@gmail.com,correo-esposa@gmail.com` (separados por coma, sin espacios extra) |
     | `GEMINI_MODEL` *(opcional)* | `gemini-3.5-flash-lite` (valor por defecto si se omite) |
   - Pulsa **Guardar propiedades de la secuencia de comandos**.
5. **Implementar como Aplicación Web:**
   - Haz clic en **Implementar → Nueva implementación**.
   - En tipo, selecciona **Aplicación web**.
   - **Ejecutar como:** `Yo` (tu cuenta de Google).
   - **Quién tiene acceso:** `Cualquier usuario` *(necesario para que el navegador en GitHub Pages pueda llamarlo; la seguridad la garantiza la validación estricta de `ALLOWED_EMAILS` dentro de `doPost`)*.
   - Pulsa **Implementar**, autoriza los permisos cuando Google lo solicite y copia la **URL de la aplicación web** (`https://script.google.com/macros/s/.../exec`).
6. **Verificar despliegue:**
   - Abre esa URL en una pestaña del navegador; deberías ver:
     ```json
     {"ok":true,"service":"vocabulario-diario-ia-proxy","status":"online"}
     ```
7. Pega esa URL en `GAS_PROXY_URL` dentro de [`js/firebase-config.js`](./js/firebase-config.js).

> **¿Por qué `api.js` envía `Content-Type: text/plain;charset=utf-8`?**
> Google Apps Script no responde peticiones *preflight* `OPTIONS` de CORS. Enviar el JSON como `text/plain` lo convierte en una petición CORS simple que funciona de forma confiable desde GitHub Pages, mientras `Code.gs` lo parsea con `JSON.parse(e.postData.contents)`.

---

## Paso 3: Desplegar en GitHub Pages

1. Crea un repositorio público en GitHub (por ejemplo: `vocabulario-diario-ia`).
2. Sube todos los archivos de esta carpeta al repositorio (verifica antes que `GEMINI_API_KEY` **no** esté en ningún archivo del repositorio).
3. En GitHub, ve a **Settings → Pages**.
4. En **Build and deployment → Source**, elige **Deploy from a branch**, selecciona la rama `main` y la carpeta `/ (root)`, y pulsa **Save**.
5. En 1–2 minutos tu app estará disponible en `https://<tu-usuario>.github.io/<tu-repo>/`.

---

## Paso 4: Primer Uso para los 2 Usuarios

1. **Usuario 1 (ej. Maquinista fluvial + Ingeniero de software):**
   - Regístrate con tu correo autorizado en `ALLOWED_EMAILS`.
   - En la pestaña **Perfil**, puedes pulsar **"Cargar ejemplo: Maquinista + Dev (A1)"**, ajustar lo que desees y guardar.
2. **Usuario 2 (tu esposa):**
   - Abre la misma URL en su teléfono, crea su cuenta con el segundo correo autorizado en `ALLOWED_EMAILS`.
   - Configura en **Perfil** su nombre, nivel (`A1`/`A2`/`B1`), profesiones/intereses, rutina diaria y meta diaria.
3. Cada usuario tendrá su historial, estadísticas, tarjetas de repaso SM-2 y exclusión de palabras completamente aislados.
