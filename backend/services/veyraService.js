// Keep this list to models supported by the Interactions API. The second model
// is used when the primary model is temporarily under heavy demand.
const DEFAULT_MODELS = ["gemini-3.5-flash-lite", "gemini-3.8-flash"];
const REQUEST_TIMEOUT_MS = getBoundedInteger(process.env.VEYRA_TIMEOUT_MS, 20000, 5000, 45000);
const REQUEST_DEADLINE_MS = getBoundedInteger(process.env.VEYRA_DEADLINE_MS, 45000, 10000, 60000);
const TRANSIENT_RETRY_LIMIT = getBoundedInteger(process.env.VEYRA_TRANSIENT_RETRIES, 0, 0, 3);
const SYSTEM_INSTRUCTION = "You are VEYRA AI, a careful investigation copilot for TraceX. Help users understand blockchain data and crypto-fraud investigation methods. Do not claim live evidence that you have not been given. When web search is enabled, distinguish sourced current facts from analysis. Keep answers practical and concise.";

function getBoundedInteger(value, fallback, minimum, maximum) {
  const parsed = Number(value);
  const number = Number.isFinite(parsed) ? Math.trunc(parsed) : fallback;
  return Math.min(Math.max(number, minimum), maximum);
}

function createError(message, status = 500) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function getModels(search = false) {
  const configured = (process.env.GEMINI_FALLBACK_MODELS || "")
    .split(",")
    .map((model) => model.trim().replace(/^models\//, ""))
    .filter(Boolean);
  const primary = (process.env.GEMINI_MODEL || DEFAULT_MODELS[0]).replace(/^models\//, "");
  const searchModel = (process.env.GEMINI_SEARCH_MODEL || "gemini-3.5-flash-lite").replace(/^models\//, "");
  return [...new Set([...(search ? [searchModel] : []), primary, ...configured, ...DEFAULT_MODELS])];
}

function normalizeHistory(history) {
  if (!Array.isArray(history)) return [];
  return history
    .slice(-10)
    .map((item) => ({
      role: item?.role === "assistant" || item?.role === "model" ? "VEYRA" : "User",
      text: String(item?.text || "").slice(0, 8000),
    }))
    .filter((item) => item.text.trim());
}

function extractErrorMessage(raw, fallback) {
  try {
    return JSON.parse(raw)?.error?.message || fallback;
  } catch {
    return raw?.trim().slice(0, 500) || fallback;
  }
}

function isRetryable(status) {
  return [408, 429, 500, 502, 503, 504].includes(Number(status));
}

function isRetryableWithoutWaitingForAnotherFullRequest(status) {
  // A timeout has already consumed the request allowance. Move to the next
  // model instead of making the user wait through another full timeout.
  return [429, 500, 502, 503].includes(Number(status));
}

function isQuotaError(error) {
  return Number(error.status) === 429 && /quota|rate limit|resource[_ ]exhausted|billing/i.test(error.message || "");
}

function isUnavailableModelError(error) {
  return /model.*(no longer available|not found|not supported)|no longer available.*model/i.test(error.message || "");
}

function supportsSearchError(error) {
  return Number(error.status) === 400 && /google_search|google search|tool/i.test(error.message || "");
}

function getRetryDelay(error, attempt) {
  const retryAfter = Number(error.retryAfterMs);
  if (Number.isFinite(retryAfter) && retryAfter > 0) return Math.min(retryAfter, 5000);
  return Math.min(500 * 2 ** attempt, 4000);
}

function parseRetryAfter(value) {
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : undefined;
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function callGemini({ apiKey, model, body, deadlineAt }) {
  const remainingMs = deadlineAt - Date.now();
  if (remainingMs <= 0) {
    throw createError("VEYRA could not complete the request within one minute. Please try again.", 504);
  }

  const controller = new AbortController();
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, Math.min(REQUEST_TIMEOUT_MS, remainingMs));
  try {
    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/interactions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
          "Api-Revision": "2026-05-20",
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      }
    );
    if (!response.ok) {
      const error = createError(
        extractErrorMessage(await response.text(), `Gemini request failed (${response.status}).`),
        response.status
      );
      error.retryAfterMs = parseRetryAfter(response.headers.get("retry-after"));
      throw error;
    }
    // Await the body before clearing the request controller. Returning the
    // promise directly caused finally to abort the body mid-parse.
    return await response.json();
  } catch (error) {
    if (timedOut || error.name === "AbortError") {
      throw createError("VEYRA could not complete the request within one minute. Please try again.", 504);
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

function extractInteractionOutput(interaction) {
  const outputBlocks = (interaction?.steps || [])
    .filter((step) => step?.type === "model_output")
    .flatMap((step) => Array.isArray(step?.content) ? step.content : []);
  const reply = outputBlocks
    .filter((block) => block?.type === "text")
    .map((block) => block.text || "")
    .join("")
    .trim();

  const seen = new Set();
  const sources = outputBlocks
    .flatMap((block) => Array.isArray(block?.annotations) ? block.annotations : [])
    .filter((annotation) => annotation?.type === "url_citation" && annotation.url && !seen.has(annotation.url) && seen.add(annotation.url))
    .slice(0, 8)
    .map((annotation) => ({ title: annotation.title || annotation.url, url: annotation.url }));
  return { reply, sources };
}

function buildInput({ message, history }) {
  const transcript = normalizeHistory(history)
    .map((turn) => `${turn.role}: ${turn.text}`)
    .join("\n\n");
  return [SYSTEM_INSTRUCTION, transcript && `Conversation so far:\n${transcript}`, `User: ${message}`]
    .filter(Boolean)
    .join("\n\n");
}

async function runModel({ apiKey, model, message, history, search, deadlineAt }) {
  const body = {
    model,
    input: buildInput({ message, history }),
    store: false,
    ...(search ? { tools: [{ type: "google_search" }] } : {}),
  };
  return callGemini({ apiKey, model, body, deadlineAt });
}

async function runModelWithRetries(request) {
  let lastError;

  for (let attempt = 0; attempt <= TRANSIENT_RETRY_LIMIT; attempt += 1) {
    try {
      return await runModel(request);
    } catch (error) {
      lastError = error;
      if (Date.now() >= request.deadlineAt) {
        throw createError("VEYRA could not complete the request within one minute. Please try again.", 504);
      }
      if (
        attempt === TRANSIENT_RETRY_LIMIT ||
        isQuotaError(error) ||
        !isRetryableWithoutWaitingForAnotherFullRequest(error.status)
      ) {
        throw error;
      }
      const delay = Math.min(getRetryDelay(error, attempt), Math.max(0, request.deadlineAt - Date.now()));
      if (delay <= 0) throw error;
      await wait(delay);
    }
  }

  throw lastError;
}

async function generateVeyraReply({ message, history, search }) {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    throw createError("VEYRA AI is not configured yet. Add GEMINI_API_KEY to backend/.env, then restart the backend.", 503);
  }

  let lastError;
  const deadlineAt = Date.now() + REQUEST_DEADLINE_MS;

  for (const model of getModels(search)) {
    try {
      const data = await runModelWithRetries({ apiKey, model, message, history, search, deadlineAt });
      const { reply, sources } = extractInteractionOutput(data);
      if (!reply) throw createError("VEYRA received an empty response from the AI service.", 502);
      return { reply, sources, model, searchUsed: Boolean(search) };
    } catch (error) {
      lastError = error;
      if (isQuotaError(error)) throw error;
      if (search && supportsSearchError(error)) {
        try {
          const data = await runModelWithRetries({ apiKey, model, message, history, search: false, deadlineAt });
          const { reply } = extractInteractionOutput(data);
          if (reply) return { reply, sources: [], model, searchUsed: false };
        } catch (fallbackError) {
          lastError = fallbackError;
        }
      }
      if (!isRetryable(error.status) && !isUnavailableModelError(error)) throw error;
    }
  }

  throw lastError || createError("VEYRA could not reach the AI service. Please try again shortly.", 503);
}

module.exports = { generateVeyraReply };
