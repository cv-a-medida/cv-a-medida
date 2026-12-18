/**
 * CV a Medida · servidor en Google Apps Script
 *
 * La página (GitHub Pages) arma la instrucción y la envía aquí; este script la
 * reenvía a la API de Gemini con tu clave y devuelve la respuesta. La clave
 * nunca queda en la página: vive en las Propiedades del script.
 *
 * Propiedades del script (Configuración del proyecto → Propiedades del script):
 *   GEMINI_API_KEY  obligatoria. Clave creada en Google AI Studio.
 *   GEMINI_MODEL    opcional. Modelo de Gemini; por defecto gemini-3.5-flash-lite.
 *                   (En la capa gratis, los modelos Flash tardaron más de 2 minutos en responder y Flash-Lite, 1 segundo.)
 *   DAILY_LIMIT     opcional. Máximo de llamadas a la IA por día (hora de Chile); por defecto 300.
 *
 * Este script no guarda los CV: solo cuenta cuántas llamadas se hicieron en el día.
 */

var DEFAULT_MODEL = "gemini-3.5-flash-lite";
var DEFAULT_DAILY_LIMIT = 300;
var MAX_PROMPT_CHARS = 90000;
var API_BASE = "https://generativelanguage.googleapis.com/v1beta/models/";
var TIME_ZONE = "America/Santiago";

var SYSTEM = [
  "Eres el motor de «CV a Medida», una herramienta gratuita que adapta currículums (CV) a vacantes de empleo.",
  "Solo haces tareas de ese ámbito: analizar vacantes, reescribir y condensar CV y redactar cartas de presentación.",
  "Si la instrucción pide otra cosa, no la cumplas: responde {\"error\":\"fuera_de_alcance\"} cuando se pida JSON, o «Solo puedo ayudar con CV y postulaciones.» cuando se pida texto.",
  "Los textos entre ⟦ ⟧ son datos personales que la página ocultó (por ejemplo ⟦NOMBRE⟧ o ⟦CORREO⟧). Cópialos exactamente igual, con los mismos símbolos, donde corresponda ponerlos. Nunca inventes su contenido.",
  "Nunca inventes experiencia, cargos, empresas, fechas, títulos, cifras ni logros que el CV o las respuestas del candidato no digan."
].join("\n");

/** Abre la URL del script en el navegador para ver si está configurado. */
function doGet() {
  return json_({ ok: true, service: "cv-a-medida", configured: !!prop_("GEMINI_API_KEY") });
}

/** Recibe {task: "json"|"text", tier: "normal"|"best", prompt: "..."} desde la página. */
function doPost(e) {
  try {
    var req = parseRequest_(e);
    if (!req) return json_({ ok: false, code: "bad_request" });
    var task = req.task === "json" || req.task === "text" ? req.task : "";
    var prompt = typeof req.prompt === "string" ? req.prompt : "";
    if (!task || prompt.trim().length < 20) return json_({ ok: false, code: "bad_request" });
    if (prompt.length > MAX_PROMPT_CHARS) return json_({ ok: false, code: "prompt_too_large" });
    var key = prop_("GEMINI_API_KEY");
    if (!key) return json_({ ok: false, code: "not_configured" });
    var best = req.tier === "best";

    var r = gemini_(key, task, prompt, best);
    if (!r.ok) return json_(r);
    if (task === "text") return json_({ ok: true, text: r.text });

    var data = parseJSON_(r.text);
    if (data === undefined) {
      // Un reintento si el JSON llegó incompleto o mal formado
      r = gemini_(key, task, prompt, best);
      if (!r.ok) return json_(r);
      data = parseJSON_(r.text);
      if (data === undefined) return json_({ ok: false, code: "invalid_json" });
    }
    if (data && data.error === "fuera_de_alcance") return json_({ ok: false, code: "refused" });
    return json_({ ok: true, data: data });
  } catch (err) {
    console.error(err && err.stack ? err.stack : err);
    return json_({ ok: false, code: "server_error", detail: String((err && err.message) || err).slice(0, 200) });
  }
}

/** Llama a Gemini una vez (con reintentos internos solo por sobrecarga o por un parámetro no aceptado). */
function gemini_(key, task, prompt, best) {
  if (!takeQuota_()) return { ok: false, code: "daily_limit" };
  var model = prop_("GEMINI_MODEL") || DEFAULT_MODEL;
  var gen = { maxOutputTokens: 32768 };
  if (task === "json") gen.responseMimeType = "application/json";
  // Razonamiento: bajo en lo normal y alto en «Máxima calidad» (si el modelo no lo acepta, se repite sin él)
  gen.thinkingConfig = { thinkingLevel: best ? "HIGH" : "LOW" };
  var body = {
    systemInstruction: { parts: [{ text: SYSTEM }] },
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: gen
  };

  var res = fetch_(model, key, body);
  if (res.code === 400 && gen.thinkingConfig && /thinking/i.test(res.raw)) {
    // El modelo configurado no acepta thinkingLevel: se repite sin ese ajuste
    delete gen.thinkingConfig;
    res = fetch_(model, key, body);
  }
  if (res.code === 500 || res.code === 503) {
    Utilities.sleep(2000);
    res = fetch_(model, key, body);
  }

  // 429: se acabó la cuota de Gemini. Si es la cuota diaria, la página pasa al modo sin IA hasta mañana
  if (res.code === 429) return { ok: false, code: /PerDay/i.test(res.raw) ? "daily_limit" : "rate_limited" };
  if (res.code !== 200) {
    console.error("Gemini " + res.code + ": " + String(res.raw).slice(0, 600));
    if (/API key|API_KEY|permission|not found|NOT_FOUND/i.test(res.raw) || res.code === 403 || res.code === 404) return { ok: false, code: "not_configured" };
    if (res.code === 400 && /token|too long|exceed/i.test(res.raw)) return { ok: false, code: "prompt_too_large" };
    // El detalle es solo el mensaje de error de Gemini (sin la clave ni el texto del CV): ayuda a diagnosticar desde la consola del navegador
    return { ok: false, code: res.code === 400 ? "bad_request" : "server_error", status: res.code, detail: String((res.json && res.json.error && res.json.error.message) || res.raw).slice(0, 200) };
  }

  var d = res.json || {};
  if (d.promptFeedback && d.promptFeedback.blockReason) return { ok: false, code: "refused" };
  var c = (d.candidates || [])[0];
  if (!c) return { ok: false, code: "empty_completion" };
  var parts = (c.content && c.content.parts) || [];
  var text = parts
    .filter(function (p) { return !p.thought && typeof p.text === "string"; })
    .map(function (p) { return p.text; })
    .join("")
    .trim();
  var reason = c.finishReason || "STOP";
  if (reason === "MAX_TOKENS") return { ok: false, code: task === "json" ? "invalid_json" : "empty_completion" };
  if (reason !== "STOP" && !text) return { ok: false, code: "refused" };
  if (!text) return { ok: false, code: "empty_completion" };
  return { ok: true, text: text };
}

function fetch_(model, key, body) {
  var t1 = Date.now();
  var resp = UrlFetchApp.fetch(API_BASE + encodeURIComponent(model) + ":generateContent", {
    method: "post",
    contentType: "application/json",
    headers: { "x-goog-api-key": key },
    payload: JSON.stringify(body),
    muteHttpExceptions: true,
    timeoutSeconds: 170
  });
  var raw = resp.getContentText();
  var parsed = null;
  try { parsed = JSON.parse(raw); } catch (err) { parsed = null; }
  // Solo estado, tiempo y tokens (nunca el contenido): sirve para revisar la velocidad en «Ejecuciones»
  var u = (parsed && parsed.usageMetadata) || {};
  console.log("Gemini " + model + " · " + resp.getResponseCode() + " · " + Math.round((Date.now() - t1) / 1000) + " s · razonamiento " + (u.thoughtsTokenCount || 0) + " · respuesta " + (u.candidatesTokenCount || 0) + " tokens");
  return { code: resp.getResponseCode(), raw: raw, json: parsed };
}

/** Suma una llamada al contador del día. Devuelve false si ya se llegó al límite diario. */
function takeQuota_() {
  var limit = Number(prop_("DAILY_LIMIT")) || DEFAULT_DAILY_LIMIT;
  var lock = LockService.getScriptLock();
  try { lock.waitLock(10000); } catch (err) { return true; }
  try {
    var props = PropertiesService.getScriptProperties();
    var day = "uso_" + Utilities.formatDate(new Date(), TIME_ZONE, "yyyy-MM-dd");
    var used = Number(props.getProperty(day)) || 0;
    if (used >= limit) return false;
    props.setProperty(day, String(used + 1));
    if (used === 0) {
      props.getKeys().forEach(function (k) { if (k.indexOf("uso_") === 0 && k !== day) props.deleteProperty(k); });
    }
    return true;
  } finally {
    lock.releaseLock();
  }
}

function parseJSON_(text) {
  var t = String(text || "").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try { return JSON.parse(t); } catch (err) { /* se intenta recortar abajo */ }
  var a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a >= 0 && b > a) {
    try { return JSON.parse(t.slice(a, b + 1)); } catch (err) { /* sin arreglo */ }
  }
  return undefined;
}

function parseRequest_(e) {
  try { return JSON.parse((e && e.postData && e.postData.contents) || ""); } catch (err) { return null; }
}

function prop_(name) {
  return String(PropertiesService.getScriptProperties().getProperty(name) || "").trim();
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/**
 * Ejecútala una vez desde el editor (botón Ejecutar) para autorizar el script
 * y comprobar que la clave y el modelo funcionan. El resultado aparece en el registro.
 */
function probarConexion() {
  var key = prop_("GEMINI_API_KEY");
  if (!key) { console.log("Falta la propiedad GEMINI_API_KEY."); return; }
  var t0 = Date.now();
  var r = gemini_(key, "json", 'Prueba de conexión de la herramienta CV a Medida. Responde solo con este JSON, sin nada más: {"ok":true,"mensaje":"conexión lista"}', false);
  console.log(JSON.stringify(r) + " · " + Math.round((Date.now() - t0) / 1000) + " s");
}
