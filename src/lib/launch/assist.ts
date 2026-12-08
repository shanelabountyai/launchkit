// The AI assist (PRD section 14): drafts a status summary for one workstream. The only adapter is FakeModel, which
// returns a stored fixture response for an exact prompt. Checks run on the response; on any failure the template
// fallback is used. The result never feeds an engine.
import { z } from 'zod';

export interface ModelPort {
  complete(prompt: string): string | null;
}

export class FakeModel implements ModelPort {
  private readonly responses: ReadonlyMap<string, string>;
  constructor(responses: Iterable<readonly [string, string]>) {
    this.responses = new Map(responses);
  }
  complete(prompt: string): string | null {
    return this.responses.get(prompt) ?? null;
  }
}

export const AssistConfig = z.object({
  illustrative: z.boolean().optional(),
  note: z.string().optional(),
  max_chars: z.number().int().min(1),
  forbidden_words: z.array(z.string().regex(/^[A-Za-z]+$/)),
});

export type SummaryInput = { name: string; done: number; total: number; blocked: number; notes: readonly string[] };
export type Rejection = 'NO_RESPONSE' | 'TOO_LONG' | 'INVENTED_NUMBER' | 'FORBIDDEN_WORD';
export type Draft = { source: 'fake_model' | 'template'; text: string; rejected: Rejection | null; prompt: string };

export function buildPrompt(i: SummaryInput): string {
  const notes = i.notes.length ? i.notes.map((n) => `- ${n}`).join('\n') : '(none)';
  return `Draft a short status summary for the ${i.name} workstream.\nTasks done: ${i.done} of ${i.total}. Blocked: ${i.blocked}.\nOwner notes:\n${notes}`;
}

export function fallbackText(i: SummaryInput): string {
  const head = `${i.name}: ${i.done} of ${i.total} tasks done, ${i.blocked} blocked.`;
  return i.notes.length ? `${head}\nOwner notes:\n${i.notes.map((n) => `- ${n}`).join('\n')}` : `${head}\nNo owner notes.`;
}

const runs = (s: string, re: RegExp) => s.match(re) ?? [];

export function check(response: string | null, prompt: string, cfgRaw: unknown): Rejection | null {
  const cfg = AssistConfig.parse(cfgRaw);
  if (response === null || response.trim().length === 0) return 'NO_RESPONSE';
  if (response.length > cfg.max_chars) return 'TOO_LONG';
  const allowed = new Set(runs(prompt, /\d+/g));
  if (runs(response, /\d+/g).some((n) => !allowed.has(n))) return 'INVENTED_NUMBER';
  const banned = new Set(cfg.forbidden_words.map((w) => w.toLowerCase()));
  if (runs(response, /[A-Za-z]+/g).some((w) => banned.has(w.toLowerCase()))) return 'FORBIDDEN_WORD';
  return null;
}

export function draftSummary(i: SummaryInput, model: ModelPort, cfg: unknown): Draft {
  const prompt = buildPrompt(i);
  const response = model.complete(prompt);
  const rejected = check(response, prompt, cfg);
  return rejected === null
    ? { source: 'fake_model', text: response!, rejected, prompt }
    : { source: 'template', text: fallbackText(i), rejected, prompt };
}
