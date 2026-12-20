/* eslint-disable */

'use strict';

const fs = require('fs');
const path = require('path');
const { performance } = require('perf_hooks');

const {
  VOICE_MODEL_DEFAULTS,
  buildVoiceInteractionParams,
} = require('../../src/AI/voice/voiceSystemPrompt');
const { buildVoiceBusinessContext } = require('../../src/AI/voice/voiceContextBuilder');
const {
  scoreCase,
  aggregateBenchmarkResults,
  formatMarkdownReport,
} = require('./voiceEvalScorer');

const DEFAULT_DATASET_PATH = path.resolve(__dirname, 'voiceEvalDataset.json');
const RETRY_DELAYS_MS = Object.freeze([500, 1500]);

/**
 * Loads `.env.local` and then `.env` from `apps/functions/` without overriding
 * variables already set in the shell environment.
 */
function loadEnvFiles() {
  const dotenv = require('dotenv');
  const envPaths = [
    path.resolve(__dirname, '../../.env.local'),
    path.resolve(__dirname, '../../.env'),
  ];

  for (const envPath of envPaths) {
    if (!fs.existsSync(envPath)) continue;
    try {
      dotenv.config({ path: envPath, override: false, quiet: true });
    } catch (_err) {
      dotenv.config({ path: envPath, override: false });
    }
  }
}

/**
 * Parses a positive integer CLI argument value.
 *
 * @param {string} flagName
 * @param {string} rawValue
 * @returns {number}
 */
function parsePositiveInt(flagName, rawValue) {
  if (rawValue === undefined || rawValue === null || !/^\d+$/.test(String(rawValue).trim())) {
    throw new Error(`Invalid ${flagName} value "${rawValue}". Expected a positive integer.`);
  }
  const parsed = Number(String(rawValue).trim());
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    throw new Error(`Invalid ${flagName} value "${rawValue}". Expected a positive integer >= 1.`);
  }
  return parsed;
}

/**
 * Parses a positive floating-point threshold in the interval (0, 1].
 *
 * @param {string} flagName
 * @param {string} rawValue
 * @returns {number}
 */
function parseThreshold(flagName, rawValue) {
  const trimmed = String(rawValue ?? '').trim();
  if (!trimmed) {
    throw new Error(`Invalid ${flagName} value "${rawValue}". Expected a finite number in (0, 1].`);
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 1) {
    throw new Error(`Invalid ${flagName} value "${rawValue}". Expected a finite number in (0, 1].`);
  }
  return parsed;
}

/**
 * Parses CLI arguments for the voice benchmark runner.
 *
 * Supported flags:
 * - --model=<id>
 * - --thinking=<level>
 * - --fallback-model=<id>
 * - --fallback-thinking=<level>
 * - --fallback-threshold=<number>
 * - --out=<path.md>
 * - --dataset=<path.json>
 * - --limit=<N>
 * - --case=<id>
 * - --concurrency=<N>
 *
 * @param {string[]} [argv=[]]
 * @returns {object}
 */
function parseArgs(argv = []) {
  const list = Array.isArray(argv) ? argv : [];
  const options = {
    model: process.env.GEMINI_VOICE_MODEL || VOICE_MODEL_DEFAULTS.model,
    thinking: process.env.GEMINI_VOICE_THINKING_LEVEL || VOICE_MODEL_DEFAULTS.thinkingLevel,
    fallbackModel: null,
    fallbackThinking: 'low',
    fallbackThreshold: 0.65,
    out: null,
    dataset: DEFAULT_DATASET_PATH,
    limit: null,
    caseId: null,
    concurrency: 1,
  };

  for (let i = 0; i < list.length; i += 1) {
    const token = String(list[i] ?? '');
    if (!token.startsWith('--')) {
      throw new Error(`Unexpected positional argument "${token}". Use --flag=value syntax.`);
    }

    const eqIndex = token.indexOf('=');
    const flag = eqIndex >= 0 ? token.slice(0, eqIndex) : token;
    let value;
    if (eqIndex >= 0) {
      value = token.slice(eqIndex + 1);
    } else if (i + 1 < list.length && !String(list[i + 1]).startsWith('--')) {
      value = list[i + 1];
      i += 1;
    } else {
      throw new Error(`Missing value for argument "${flag}".`);
    }

    const trimmed = String(value).trim();

    switch (flag) {
      case '--model':
        if (!trimmed) throw new Error('--model must be a non-empty string.');
        options.model = trimmed;
        break;
      case '--thinking':
        if (!trimmed) throw new Error('--thinking must be a non-empty string.');
        options.thinking = trimmed;
        break;
      case '--fallback-model':
        if (!trimmed) throw new Error('--fallback-model must be a non-empty string.');
        options.fallbackModel = trimmed;
        break;
      case '--fallback-thinking':
        if (!trimmed) throw new Error('--fallback-thinking must be a non-empty string.');
        options.fallbackThinking = trimmed;
        break;
      case '--fallback-threshold':
        options.fallbackThreshold = parseThreshold('--fallback-threshold', trimmed);
        break;
      case '--out':
        if (!trimmed) throw new Error('--out must be a non-empty file path.');
        options.out = path.resolve(trimmed);
        break;
      case '--dataset':
        if (!trimmed) throw new Error('--dataset must be a non-empty file path.');
        options.dataset = path.resolve(trimmed);
        break;
      case '--limit':
        options.limit = parsePositiveInt('--limit', trimmed);
        break;
      case '--case':
        if (!trimmed) throw new Error('--case must be a non-empty case id.');
        options.caseId = trimmed;
        break;
      case '--concurrency':
        options.concurrency = parsePositiveInt('--concurrency', trimmed);
        break;
      default:
        throw new Error(`Unknown argument "${flag}".`);
    }
  }

  return options;
}

/**
 * Scrubs any occurrence of the API key or key-like query parameters from text.
 *
 * @param {*} errOrMessage
 * @param {string} [apiKey]
 * @returns {string}
 */
function sanitizeErrorMessage(errOrMessage, apiKey = '') {
  let msg = '';
  if (errOrMessage instanceof Error) {
    msg = errOrMessage.message || String(errOrMessage);
  } else if (typeof errOrMessage === 'string') {
    msg = errOrMessage;
  } else if (errOrMessage && typeof errOrMessage === 'object') {
    msg = errOrMessage.message || String(errOrMessage);
  } else {
    msg = String(errOrMessage ?? 'Unknown error');
  }

  if (apiKey && typeof apiKey === 'string' && apiKey.length >= 6) {
    msg = msg.split(apiKey).join('[REDACTED]');
  }
  msg = msg.replace(/AIza[0-9A-Za-z_-]{10,}/g, '[REDACTED_KEY]');
  msg = msg.replace(/([?&]key=)[^&\s"']+/gi, '$1[REDACTED]');
  msg = msg.replace(/(x-goog-api-key\s*[:=]\s*)[^\s"',;]+/gi, '$1[REDACTED]');

  return msg;
}

/**
 * Extracts HTTP-like status code from SDK or network errors when available.
 *
 * @param {*} err
 * @returns {number|null}
 */
function getErrorStatus(err) {
  if (!err || typeof err !== 'object') return null;
  const candidates = [
    err.status,
    err.statusCode,
    err.code,
    err.response && err.response.status,
    err.error && err.error.code,
  ];
  for (const candidate of candidates) {
    const num = Number(candidate);
    if (Number.isInteger(num) && num >= 100 && num <= 599) {
      return num;
    }
  }
  return null;
}

/**
 * Determines whether an error represents an authentication/authorization failure (401/403).
 *
 * @param {*} err
 * @returns {boolean}
 */
function isAuthError(err) {
  const status = getErrorStatus(err);
  if (status === 401 || status === 403) return true;

  const text = `${err && err.code ? err.code : ''} ${err && err.status ? err.status : ''} ${err && err.message ? err.message : ''}`.toUpperCase();
  if (
    text.includes('UNAUTHENTICATED') ||
    text.includes('PERMISSION_DENIED') ||
    text.includes('API_KEY_INVALID') ||
    text.includes('INVALID API KEY')
  ) {
    return true;
  }

  return false;
}

/**
 * Determines whether an error is transient and eligible for retry (429/5xx/network).
 *
 * @param {*} err
 * @returns {boolean}
 */
function isTransientError(err) {
  if (isAuthError(err)) return false;

  const status = getErrorStatus(err);
  if (status === 429 || (status !== null && status >= 500 && status <= 599)) {
    return true;
  }

  const code = String(
    (err && err.code) || (err && err.cause && err.cause.code) || ''
  ).toUpperCase();
  const transientCodes = new Set([
    'ECONNRESET',
    'ETIMEDOUT',
    'ENOTFOUND',
    'EAI_AGAIN',
    'ECONNABORTED',
    'EPIPE',
    'UND_ERR_CONNECT_TIMEOUT',
    'UND_ERR_SOCKET',
    'UND_ERR_HEADERS_TIMEOUT',
    'RESOURCE_EXHAUSTED',
    'UNAVAILABLE',
    'INTERNAL',
    'DEADLINE_EXCEEDED',
  ]);
  if (transientCodes.has(code)) return true;

  const msg = String((err && err.message) || '').toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('rate limit') ||
    msg.includes('resource_exhausted') ||
    msg.includes('unavailable') ||
    msg.includes('deadline exceeded') ||
    msg.includes('fetch failed') ||
    msg.includes('socket hang up') ||
    msg.includes('timed out') ||
    msg.includes('timeout') ||
    /\b50[0234]\b/.test(msg)
  );
}

/**
 * Defensively extracts text output from a `@google/genai` Interactions API response.
 * Prefers `interaction.output_text`, falling back to `interaction.steps` entries
 * where `step.type === 'model_output'`.
 *
 * @param {object} interaction
 * @returns {string|null}
 */
function extractOutputText(interaction) {
  if (!interaction || typeof interaction !== 'object') {
    return null;
  }

  if (typeof interaction.output_text === 'string' && interaction.output_text.trim().length > 0) {
    return interaction.output_text;
  }

  if (Array.isArray(interaction.steps)) {
    const parts = [];
    for (const step of interaction.steps) {
      if (!step || step.type !== 'model_output') continue;
      if (typeof step.text === 'string' && step.text.length > 0) {
        parts.push(step.text);
      }
      if (Array.isArray(step.content)) {
        for (const item of step.content) {
          if (typeof item === 'string' && item.length > 0) {
            parts.push(item);
          } else if (
            item &&
            typeof item === 'object' &&
            item.type === 'text' &&
            typeof item.text === 'string'
          ) {
            parts.push(item.text);
          }
        }
      }
    }
    if (parts.length > 0) {
      const joined = parts.join('');
      if (joined.trim().length > 0) {
        return joined;
      }
    }
  }

  return typeof interaction.output_text === 'string' ? interaction.output_text : null;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Calls `ai.interactions.create(params)` with up to 2 retries on transient errors.
 * Times the actual attempt duration with `performance.now()`.
 *
 * @param {object} params
 * @param {object} params.ai
 * @param {object} params.requestParams
 * @param {string} params.apiKey
 * @returns {Promise<{ interaction: object|null, latencyMs: number, error: string|null, isAuth: boolean }>}
 */
async function callWithRetries({ ai, requestParams, apiKey }) {
  const maxAttempts = RETRY_DELAYS_MS.length + 1;
  let lastLatencyMs = 0;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const startedAt = performance.now();
    try {
      const interaction = await ai.interactions.create(requestParams);
      const latencyMs = Math.round((performance.now() - startedAt) * 100) / 100;
      return { interaction, latencyMs, error: null, isAuth: false };
    } catch (err) {
      lastLatencyMs = Math.round((performance.now() - startedAt) * 100) / 100;
      if (isAuthError(err)) {
        return {
          interaction: null,
          latencyMs: lastLatencyMs,
          error: sanitizeErrorMessage(err, apiKey),
          isAuth: true,
        };
      }

      const canRetry = attempt < RETRY_DELAYS_MS.length && isTransientError(err);
      if (!canRetry) {
        return {
          interaction: null,
          latencyMs: lastLatencyMs,
          error: sanitizeErrorMessage(err, apiKey),
          isAuth: false,
        };
      }

      await sleep(RETRY_DELAYS_MS[attempt]);
    }
  }

  return {
    interaction: null,
    latencyMs: lastLatencyMs,
    error: 'Exhausted retries without response',
    isAuth: false,
  };
}

function formatFailedChecksSummary(result) {
  if (result.error) {
    return `[error: ${String(result.error).slice(0, 140)}]`;
  }
  if (Array.isArray(result.failedChecks) && result.failedChecks.length > 0) {
    const labels = result.failedChecks.slice(0, 4).map((check) => {
      if (typeof check === 'string') return check;
      return check.field || check.metric || 'check';
    });
    const extra = result.failedChecks.length > 4 ? `,+${result.failedChecks.length - 4}` : '';
    return `[${labels.join(', ')}${extra}]`;
  }
  if (!result.jsonValid && Array.isArray(result.schemaErrors) && result.schemaErrors.length > 0) {
    return `[schema: ${result.schemaErrors.length} err]`;
  }
  return '';
}

function formatPct(rate) {
  if (typeof rate !== 'number' || !Number.isFinite(rate)) return 'N/A';
  return `${(rate * 100).toFixed(1)}%`;
}

function formatMs(ms) {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return 'N/A';
  return `${Math.round(ms)}ms`;
}

function formatUsd(usd) {
  if (typeof usd !== 'number' || !Number.isFinite(usd)) return 'N/A';
  return `$${usd.toFixed(6)}`;
}

function formatMetricCell(entry) {
  if (!entry || typeof entry !== 'object') return 'N/A';
  if (typeof entry.total === 'number' && entry.total > 0) {
    return `${formatPct(entry.rate)} (${entry.passed}/${entry.total})`;
  }
  return formatPct(entry.rate);
}

function extractTargetStatus(targets, key) {
  if (!targets || typeof targets !== 'object') return 'N/A';
  const entry = targets[key];
  if (typeof entry === 'boolean') return entry ? 'PASS' : 'FAIL';
  if (entry && typeof entry === 'object') {
    if (typeof entry.passed === 'boolean') return entry.passed ? 'PASS' : 'FAIL';
    if (typeof entry.pass === 'boolean') return entry.pass ? 'PASS' : 'FAIL';
    if (typeof entry.met === 'boolean') return entry.met ? 'PASS' : 'FAIL';
  }
  return 'N/A';
}

function printSummaryTable(summary) {
  const fa = summary.fieldAccuracy || {};
  const latency = summary.latency || {};
  const tokens = summary.tokens || {};
  const cost = summary.cost || {};
  const targets = summary.targets || summary.targetStatus || summary.kpis || {};

  const avgInput =
    tokens.avgInputTokens ?? (tokens.avg && tokens.avg.inputTokens) ?? null;
  const avgOutput =
    tokens.avgOutputTokens ?? (tokens.avg && tokens.avg.outputTokens) ?? null;
  const avgThinking =
    tokens.avgThinkingTokens ?? (tokens.avg && tokens.avg.thinkingTokens) ?? null;
  const avgTotal =
    tokens.avgTotalTokens ?? (tokens.avg && tokens.avg.totalTokens) ?? null;

  const avgTokensText = [
    avgTotal !== null ? `total ${Math.round(avgTotal)}` : null,
    avgInput !== null ? `in ${Math.round(avgInput)}` : null,
    avgOutput !== null ? `out ${Math.round(avgOutput)}` : null,
    avgThinking !== null && avgThinking > 0 ? `think ${Math.round(avgThinking)}` : null,
  ]
    .filter(Boolean)
    .join(' | ') || 'N/A';

  const rows = [
    ['Model / Thinking', `${summary.model || 'N/A'} / ${summary.thinkingLevel || 'N/A'}`, 'INFO'],
  ];

  const fallback = summary.fallback;
  if (fallback && fallback.enabled) {
    rows.push([
      'Fallback / Thinking',
      `${fallback.fallbackModel || 'N/A'} / ${fallback.fallbackThinkingLevel || 'N/A'}`,
      'INFO',
    ]);
    rows.push([
      'Escalations',
      `${fallback.escalatedCount ?? 0}/${summary.totalCases} (${formatPct(fallback.escalationRate)})`,
      'INFO',
    ]);
  }

  rows.push(
    ['Cases Passed', `${summary.passedCases}/${summary.totalCases} (${formatPct(summary.overallPassRate)})`, 'INFO'],
    ['JSON Validity (>=98%)', `${formatPct(summary.jsonValidRate)} (${summary.jsonValidCount}/${summary.totalCases})`, extractTargetStatus(targets, 'jsonValid')],
    ['Type + Category (>=92%)', formatMetricCell(fa.typeAndCategory), extractTargetStatus(targets, 'typeAndCategory')],
    ['Materials Detection (=100%)', formatMetricCell(fa.materialsDetection), extractTargetStatus(targets, 'materialsDetection')],
    ['Latency p50 / p95 (<4000ms)', `${formatMs(latency.p50Ms)} / ${formatMs(latency.p95Ms)}`, extractTargetStatus(targets, 'latencyP95')],
    ['Avg Tokens / Case', avgTokensText, 'INFO'],
    ['Est. Cost USD (total / avg)', `${formatUsd(cost.totalEstimatedCostUsd)} / ${formatUsd(cost.avgEstimatedCostUsd)}`, 'INFO']
  );

  const col1 = 30;
  const col2 = 34;
  const col3 = 6;
  const line = `${'-'.repeat(col1 + 2)}+${'-'.repeat(col2 + 2)}+${'-'.repeat(col3 + 2)}`;

  console.log('');
  console.log('Voice Benchmark Summary');
  console.log(line);
  console.log(` ${'Metric'.padEnd(col1)} | ${'Value'.padEnd(col2)} | ${'KPI'.padEnd(col3)} `);
  console.log(line);
  for (const [metric, value, status] of rows) {
    console.log(` ${String(metric).padEnd(col1)} | ${String(value).padEnd(col2)} | ${String(status).padEnd(col3)} `);
  }
  console.log(line);
  console.log('');
}

async function runBenchmark(argv = process.argv.slice(2)) {
  loadEnvFiles();
  const args = parseArgs(argv);

  const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    console.error('ERROR: GEMINI_API_KEY is missing or empty. Set it in your shell or apps/functions/.env(.local).');
    process.exitCode = 1;
    return;
  }

  if (!fs.existsSync(args.dataset)) {
    console.error(`ERROR: Dataset file not found: ${args.dataset}`);
    process.exitCode = 1;
    return;
  }

  const dataset = JSON.parse(fs.readFileSync(args.dataset, 'utf8'));
  if (!dataset || !Array.isArray(dataset.cases)) {
    console.error('ERROR: Invalid dataset format. Expected top-level object with "cases" array.');
    process.exitCode = 1;
    return;
  }

  let selectedCases = dataset.cases;
  if (args.caseId) {
    selectedCases = selectedCases.filter((item) => item && item.id === args.caseId);
    if (selectedCases.length === 0) {
      console.error(`ERROR: Case "${args.caseId}" was not found in dataset.`);
      process.exitCode = 1;
      return;
    }
  }
  if (args.limit !== null) {
    selectedCases = selectedCases.slice(0, args.limit);
  }
  if (selectedCases.length === 0) {
    console.error('ERROR: No benchmark cases selected.');
    process.exitCode = 1;
    return;
  }

  const useFallback = Boolean(args.fallbackModel);
  const fallbackPolicy = useFallback
    ? require('../../src/AI/voice/voiceFallbackPolicy')
    : null;

  const { GoogleGenAI } = require('@google/genai');
  const ai = new GoogleGenAI({ apiKey });

  const { contextText, stats: contextStats } = buildVoiceBusinessContext(dataset.fixture || {});
  const fallbackBanner = useFallback
    ? ` | fallback=${args.fallbackModel} (${args.fallbackThinking}, thr=${args.fallbackThreshold})`
    : '';
  console.log(
    `Running ${selectedCases.length} case(s) | model=${args.model} | thinking=${args.thinking}${fallbackBanner} | concurrency=${args.concurrency} | ctx=${contextStats.contextChars} chars (~${contextStats.estimatedContextTokens} tok)`
  );

  const total = selectedCases.length;
  const caseResults = new Array(total);
  let nextIndex = 0;
  let completed = 0;
  let authAbortError = null;

  async function worker() {
    while (true) {
      if (authAbortError) return;
      const idx = nextIndex;
      if (idx >= total) return;
      nextIndex += 1;

      const testCase = selectedCases[idx];
      let scored;
      let displayLatencyMs = 0;
      let escalationNote = '';

      if (useFallback) {
        const { executeWithVoiceFallback, DEFAULT_VOICE_FALLBACK_CONFIG } = fallbackPolicy;
        const primaryRequest = {
          model: args.model,
          thinkingLevel: args.thinking,
          requestParams: buildVoiceInteractionParams({
            modality: 'text',
            contextText,
            userText: testCase.inputText,
            model: args.model,
            thinkingLevel: args.thinking,
          }),
        };
        const fallbackRequest = {
          model: args.fallbackModel,
          thinkingLevel: args.fallbackThinking,
          requestParams: buildVoiceInteractionParams({
            modality: 'text',
            contextText,
            userText: testCase.inputText,
            model: args.fallbackModel,
            thinkingLevel: args.fallbackThinking,
          }),
        };

        const invokeModel = async (req) => {
          const requestParams =
            req.requestParams ||
            buildVoiceInteractionParams({
              modality: 'text',
              contextText,
              userText: testCase.inputText,
              model: req.model,
              thinkingLevel: req.thinkingLevel,
            });
          const callResult = await callWithRetries({ ai, requestParams, apiKey });
          if (callResult.isAuth) {
            const authErr = new Error(`Authentication failed (aborting benchmark): ${callResult.error}`);
            authErr.status = 401;
            authErr.isAuth = true;
            throw authErr;
          }
          if (callResult.error) {
            const apiErr = new Error(callResult.error);
            apiErr.latencyMs = callResult.latencyMs;
            throw apiErr;
          }
          const rawText = callResult.interaction ? extractOutputText(callResult.interaction) : null;
          const usage =
            callResult.interaction &&
            (callResult.interaction.usage || callResult.interaction.usage_metadata || null);
          return { rawText, latencyMs: callResult.latencyMs, usage };
        };

        let execRes;
        try {
          execRes = await executeWithVoiceFallback({
            invokeModel,
            primaryRequest,
            fallbackRequest,
            modality: 'text',
            config: {
              ...DEFAULT_VOICE_FALLBACK_CONFIG,
              primaryModel: args.model,
              primaryThinkingLevel: args.thinking,
              fallbackModel: args.fallbackModel,
              fallbackThinkingLevel: args.fallbackThinking,
              minConfidenceThreshold: args.fallbackThreshold,
            },
          });
        } catch (err) {
          if (isAuthError(err) || (err && err.isAuth)) {
            authAbortError =
              err && String(err.message || '').startsWith('Authentication failed')
                ? err
                : new Error(`Authentication failed (aborting benchmark): ${sanitizeErrorMessage(err, apiKey)}`);
            return;
          }
          throw err;
        }

        displayLatencyMs = execRes.totalLatencyMs;
        scored = scoreCase({
          testCase,
          rawResponse: execRes.rawText,
          latencyMs: execRes.totalLatencyMs,
          usage: execRes.combinedUsage,
          error: execRes.error,
          escalated: execRes.escalated,
          escalationReasons: execRes.escalationReasons,
          finalModel: execRes.model,
          costUsd: execRes.totalEstimatedCostUsd,
        });

        if (execRes.escalated) {
          const reasons = Array.isArray(execRes.escalationReasons)
            ? execRes.escalationReasons.join(', ')
            : '';
          escalationNote = ` [ESCALATED -> ${args.fallbackModel}: ${reasons}]`;
        }
      } else {
        const requestParams = buildVoiceInteractionParams({
          modality: 'text',
          contextText,
          userText: testCase.inputText,
          model: args.model,
          thinkingLevel: args.thinking,
        });

        const callResult = await callWithRetries({ ai, requestParams, apiKey });
        if (callResult.isAuth) {
          authAbortError = new Error(`Authentication failed (aborting benchmark): ${callResult.error}`);
          return;
        }

        const rawText = callResult.interaction ? extractOutputText(callResult.interaction) : null;
        const usage =
          callResult.interaction &&
          (callResult.interaction.usage || callResult.interaction.usage_metadata || null);

        displayLatencyMs = callResult.latencyMs;
        scored = scoreCase({
          testCase,
          rawResponse: rawText,
          latencyMs: callResult.latencyMs,
          usage,
          error: callResult.error,
        });
      }

      caseResults[idx] = scored;
      completed += 1;

      const statusLabel = scored.passed ? 'PASS' : 'FAIL';
      const detail = scored.passed ? '' : ` ${formatFailedChecksSummary(scored)}`;
      console.log(`[${completed}/${total}] ${statusLabel} ${testCase.id} (${Math.round(displayLatencyMs)}ms)${detail}${escalationNote}`);
    }
  }

  const workerCount = Math.min(args.concurrency, total);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));

  if (authAbortError) {
    console.error(`ERROR: ${authAbortError.message}`);
    process.exitCode = 1;
    return;
  }

  const aggregateParams = {
    caseResults,
    model: args.model,
    thinkingLevel: args.thinking,
    runAt: new Date().toISOString(),
  };
  if (useFallback) {
    aggregateParams.fallbackModel = args.fallbackModel;
    aggregateParams.fallbackThinkingLevel = args.fallbackThinking;
  }
  const summary = aggregateBenchmarkResults(aggregateParams);

  printSummaryTable(summary);

  if (args.out) {
    fs.mkdirSync(path.dirname(args.out), { recursive: true });
    const report = formatMarkdownReport(summary);
    fs.writeFileSync(args.out, report, 'utf8');
    console.log(`Markdown report written to: ${args.out}`);
  }
}

module.exports = {
  loadEnvFiles,
  parseArgs,
  sanitizeErrorMessage,
  isAuthError,
  isTransientError,
  extractOutputText,
  runBenchmark,
};

if (require.main === module) {
  runBenchmark().catch((err) => {
    const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
    console.error(`FATAL: ${sanitizeErrorMessage(err, apiKey)}`);
    process.exit(1);
  });
}
