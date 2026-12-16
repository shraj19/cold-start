/**
 * Cost, Token Usage, and Latency Tracking
 * 
 * Wraps extraction to measure:
 * - LLM API costs (based on model pricing)
 * - Token usage (input + output)
 * - Execution time (wall clock, batch time)
 * - Cost per entity extracted
 * - Cost per loop extracted
 */

import type { Chat, Message, Seed, Output } from "../../src/types/index.js";
import { extract } from "../../src/extract/index.js";

// ============================================================
// Model Pricing (USD per 1M tokens)
// ============================================================

export const MODEL_PRICING: Record<string, { input: number; output: number }> = {
  "deepseek/deepseek-v4.1-flash-1017": {
    input: 0.14, // $0.14 per 1M input tokens
    output: 0.28, // $0.28 per 1M output tokens
  },
  "baidu/ernie-5.5-flash-preview": {
    input: 1.0,
    output: 1.0,
  },
  "openai/gpt-4o-mini": {
    input: 0.15,
    output: 0.6,
  },
  "openai/gpt-4o": {
    input: 2.5,
    output: 10.0,
  },
};

// ============================================================
// Metrics Collection
// ============================================================

export interface MetricsSnapshot {
  model: string;
  startTime: number;
  endTime: number;
  durationMs: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  costUSD: number;
  costPerEntity: number;
  costPerLoop: number;
  timestamp: string;
}

/**
 * Global metrics storage (populated during extraction via instrumentation)
 */
let currentMetrics: Partial<MetricsSnapshot> = {};

export function resetMetrics() {
  currentMetrics = {
    startTime: Date.now(),
  };
}

export function recordMetrics(partial: Partial<MetricsSnapshot>) {
  currentMetrics = { ...currentMetrics, ...partial };
}

export function getCurrentMetrics(): Partial<MetricsSnapshot> {
  return currentMetrics;
}

export function captureMetrics(output: Output, model: string): MetricsSnapshot {
  const endTime = Date.now();
  const startTime = currentMetrics.startTime ?? endTime;
  const durationMs = endTime - startTime;

  const inputTokens = currentMetrics.inputTokens ?? 0;
  const outputTokens = currentMetrics.outputTokens ?? 0;
  const totalTokens = inputTokens + outputTokens;

  // Calculate cost
  const pricing = MODEL_PRICING[model] ?? { input: 0, output: 0 };
  const costUSD =
    (inputTokens / 1_000_000) * pricing.input +
    (outputTokens / 1_000_000) * pricing.output;

  // Cost per entity
  const totalEntities = output.people.length + output.organisations.length + output.chats.length;
  const costPerEntity = totalEntities > 0 ? costUSD / totalEntities : 0;

  // Cost per loop
  const costPerLoop = output.open_loops.length > 0 ? costUSD / output.open_loops.length : 0;

  return {
    model,
    startTime,
    endTime,
    durationMs,
    inputTokens,
    outputTokens,
    totalTokens,
    costUSD,
    costPerEntity,
    costPerLoop,
    timestamp: new Date().toISOString(),
  };
}

// ============================================================
// Instrumented Extract Wrapper
// ============================================================

export async function extractWithMetrics(
  chats: Chat[],
  messages: Message[],
  seed: Seed
): Promise<{ output: Output; metrics: MetricsSnapshot }> {
  const model = process.env.LLM_MODEL ?? "unknown";

  resetMetrics();

  // Run extraction
  const output = await extract(chats, messages, seed);

  // TODO: Instrument LLM calls to populate inputTokens, outputTokens
  // For now, we'll need to hook into the LLM provider to capture token usage

  const metrics = captureMetrics(output, model);

  return { output, metrics };
}

// ============================================================
// Metrics Reporting
// ============================================================

export function formatMetricsReport(metrics: MetricsSnapshot): string {
  return `
📊 METRICS REPORT
─────────────────────────────────────────
Model:              ${metrics.model}
Duration:           ${(metrics.durationMs / 1000).toFixed(1)}s
Input Tokens:       ${metrics.inputTokens.toLocaleString()}
Output Tokens:      ${metrics.outputTokens.toLocaleString()}
Total Tokens:       ${metrics.totalTokens.toLocaleString()}
Cost (USD):         $${metrics.costUSD.toFixed(4)}
Cost/Entity:        $${metrics.costPerEntity.toFixed(6)}
Cost/Loop:          $${metrics.costPerLoop.toFixed(6)}
Timestamp:          ${metrics.timestamp}
─────────────────────────────────────────
`;
}

/**
 * Comparison of multiple runs
 */
export function compareMetrics(runs: MetricsSnapshot[]): string {
  if (runs.length === 0) return "No runs to compare";

  const header = `Model${"".padEnd(25)} | Tokens | Cost    | Time   | $/Entity | $/Loop`;
  const separator = "─".repeat(90);

  const rows = runs.map((m) => {
    const model = (m.model ?? "?").padEnd(27);
    const tokens = String(m.totalTokens).padStart(6);
    const cost = `$${m.costUSD.toFixed(4)}`.padStart(7);
    const time = `${(m.durationMs / 1000).toFixed(1)}s`.padStart(6);
    const perEntity = `$${m.costPerEntity.toFixed(5)}`.padStart(8);
    const perLoop = `$${m.costPerLoop.toFixed(5)}`.padStart(8);

    return `${model} | ${tokens} | ${cost} | ${time} | ${perEntity} | ${perLoop}`;
  });

  return [header, separator, ...rows].join("\n");
}
