# CV a Medida: sitio web gratuito

Una página para adaptar un CV a una vacante. Mide el calce ATS, usa las palabras clave del aviso y deja el CV en máximo 2 páginas. La IA es Gemini de Google y se conecta a través de un pequeño servidor en Google Apps Script. La página se publica gratis en GitHub Pages.

## Qué hay en esta carpeta

| Archivo | Para qué sirve |
|---|---|
| `index.html` | La página completa. |
| `config.js` | Aquí va la dirección (URL) de tu servidor de Apps Script. |
| `apps-script/Codigo.gs` | El código del servidor. Se copia en Google Apps Script. |

La clave de Gemini **nunca** va en estos archivos. Solo se guarda en Apps Script.

## Lo que necesitas

- Una cuenta de Google (sirve una cuenta personal de Gmail).
- Una cuenta de GitHub.

Todo lo que sigue es gratis.

---

## Paso 1. Crear la clave de Gemini

1. Entra a [aistudio.google.com](https://aistudio.google.com) con tu cuenta de Google.
2. Busca **Get API key** (Obtener clave de API) y crea una clave nueva.
3. Cópiala y guárdala en un lugar seguro. No la compartas ni la pegues en la página.

## Paso 2. Crear el servidor en Google Apps Script

1. Entra a [script.google.com](https://script.google.com) y presiona **Nuevo proyecto**. Ponle de nombre `CV a Medida - servidor`.
2. Borra lo que trae el archivo `Código.gs` y pega todo el contenido de `apps-script/Codigo.gs`. Guarda con el ícono del disquete.
3. Abre **Configuración del proyecto** (el engranaje de la izquierda). Baja hasta **Propiedades del script** y agrega:
   - `GEMINI_API_KEY`: pega tu clave de Gemini.
   - `DAILY_LIMIT` (opcional): cuántas llamadas a la IA se permiten por día. Si no lo pones, son 300.
   - `GEMINI_MODEL` (opcional): el modelo de Gemini. Si no lo pones, usa `gemini-3.5-flash-lite`, que en la capa gratis responde en segundos. En nuestra prueba de diciembre de 2026, los modelos Flash gratis tardaron más de 2 minutos o no respondieron.
4. Vuelve al editor. En la lista de funciones de arriba elige `probarConexion` y presiona **Ejecutar**.
   - Google te pedirá autorizar el script. Elige tu cuenta y presiona **Permitir**.
   - Si aparece «Google no verificó esta app», entra a **Configuración avanzada** y luego a **Ir a CV a Medida**. Es tu propio script.
   - En el registro de abajo debe aparecer `{"ok":true,...}`. Si aparece un error, revisa la clave.
5. Presiona **Implementar → Nueva implementación**. En el engranaje, elige **App web** y configura:
   - **Ejecutar como:** Yo.
   - **Usuarios con acceso:** Cualquiera. Es importante: con «Solo yo» o «Cualquier persona que tenga una Cuenta de Google», la página no podrá conectarse.
6. Presiona **Implementar** y copia la **URL de la aplicación web**. Termina en `/exec`.
7. Para probarla, abre esa URL en el navegador. Debe mostrar `{"ok":true,"service":"cv-a-medida","configured":true}`.

## Paso 3. Publicar la página en GitHub Pages

1. En [github.com](https://github.com) presiona **New repository**. Nómbralo `cv-a-medida`, déjalo **Public** y presiona **Create repository**.
2. Presiona **uploading an existing file**. Arrastra `index.html`, `config.js`, `README.md` y la carpeta `apps-script`. Presiona **Commit changes**.
3. Abre `config.js` en GitHub y presiona el lápiz para editarlo. Pega la URL de Apps Script entre las comillas:
   ```js
   window.CV_CONFIG = {
     apiUrl: "https://script.google.com/macros/s/.../exec"
   };
   ```
   Presiona **Commit changes**.
4. Entra a **Settings → Pages**. En **Source** elige **Deploy from a branch**, luego la rama **main** y la carpeta **/(root)**. Presiona **Save**.
5. En uno o dos minutos aparecerá tu dirección: `https://TU-USUARIO.github.io/cv-a-medida/`.

## Paso 4. Probarlo

Abre tu dirección y pega un CV y una vacante. Marca la casilla de privacidad y presiona **Adaptar mi CV**.

Adaptar un CV toma alrededor de un minuto, en tres pasos: la IA analiza la vacante, redacta el CV y revisa que no haya nada inventado. Las correcciones de esa revisión aparecen en la pestaña **Cambios**.

---

## Cómo hacer cambios después

- **Cambiaste `Codigo.gs`:** en Apps Script entra a **Implementar → Administrar las implementaciones**. Presiona el lápiz, elige **Versión: Nueva versión** y presiona **Implementar**. La URL no cambia.
- **Cambiaste `index.html`:** vuelve a subirlo al repositorio. GitHub Pages se actualiza solo en uno o dos minutos.

## Límites

- **Gemini gratis:** tiene límites de llamadas por minuto y por día por proyecto. Los ves en [aistudio.google.com/rate-limit](https://aistudio.google.com/rate-limit). Adaptar un CV usa 2 o 3 llamadas.
  - Cuando se acaba la cuota del día, la página lo avisa y ofrece «Copiar instrucción para tu IA».
  - Cuando se acaba la cuota del minuto, la página pide esperar.
- **`DAILY_LIMIT`:** es tu propio tope diario. Lo cuenta el servidor en hora de Chile.
- **Apps Script gratis:** permite 20.000 llamadas externas por día y 30 ejecuciones al mismo tiempo por cuenta. Si mucha gente usa la página a la vez, algunas solicitudes pueden fallar y la persona tendrá que reintentar.
- **Si el sitio crece:** activa la facturación en el proyecto de Google Cloud de tu clave para pasar a Gemini de pago. Además, en la capa de pago Google no usa los textos para mejorar sus productos.

## Privacidad

- En el uso gratuito de Gemini, Google usa lo que se le envía para mejorar sus productos y personas de Google pueden revisarlo. Sus condiciones piden no enviar información personal.
- Por eso la página hace tres cosas:
  - Pide consentimiento.
  - Antes de enviar el texto, reemplaza el nombre, RUT, teléfono, correo, dirección, fecha de nacimiento y enlaces por marcas como `⟦NOMBRE⟧`.
  - Repone esos datos en el navegador de cada persona.
- El resto del CV (empresas, cargos y fechas) igual describe a la persona. Para un sitio público con muchos usuarios, lo recomendable es usar la capa de pago de Gemini.
- El servidor no guarda los CV: solo cuenta las llamadas del día.
- Agrega en la sección «Privacidad» de `index.html` un correo de contacto del responsable del sitio. Revisa también qué te exige la ley de protección de datos personales vigente en Chile.
