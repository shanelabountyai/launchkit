'use client';
import { useRouter } from 'next/navigation';
import { useActionState, useEffect } from 'react';
import { detailLine, resultLine } from './words';

// The one client form of the launch pages (DESIGN-BRIEF 4, "Forms" and "Result codes"). It posts to the Phase 2
// actions unchanged and shows what they return: a result code and its detail codes in words, or a refusal message.
// The form decides nothing; the engine judged the event before the action returned.

type Result = { error?: string; notice?: string; code?: string; details?: { code: string; items: string[] }[]; launchId?: string | null } | null;

/**
 * FormData → the action's input. Empty fields are left out, so an optional field the user did not fill is absent, as
 * the engine's strict payloads expect (D-053). `name[]` fields become arrays (`arrays` lists those that start empty, so
 * an unticked checkbox group still sends []). `c.0.text`-style fields become a list of objects with
 * their empty fields left out, and a row left wholly empty is dropped (the decision form's conditions).
 */
export function toInput(form: FormData, arrays: readonly string[] = []): Record<string, unknown> {
  const out: Record<string, unknown> = Object.fromEntries(arrays.map((a) => [a, []]));
  const rows = new Map<string, Map<number, Record<string, string>>>();
  for (const [k, raw] of form) {
    if (typeof raw !== 'string') continue;
    const row = /^(\w+)\.(\d+)\.(\w+)$/.exec(k);
    if (row) {
      const [, list, i, field] = row;
      if (!rows.has(list!)) rows.set(list!, new Map());
      const byIndex = rows.get(list!)!;
      if (!byIndex.has(Number(i))) byIndex.set(Number(i), {});
      if (raw.trim() !== '') byIndex.get(Number(i))![field!] = raw.trim(); // an empty field is absent, as elsewhere
    } else if (k.endsWith('[]')) {
      const key = k.slice(0, -2);
      out[key] = [...((out[key] as string[] | undefined) ?? []), raw];
    } else if (raw !== '') {
      out[k] = raw;
    }
  }
  for (const [list, byIndex] of rows) {
    const filled = [...byIndex.entries()].sort(([a], [b]) => a - b).map(([, r]) => r).filter((r) => Object.keys(r).length > 0);
    if (filled.length) out[list] = filled;
  }
  return out;
}

export function EventForm({
  action,
  children,
  arrays,
  next,
  label,
}: {
  action: (input: unknown) => Promise<unknown>;
  children: React.ReactNode;
  arrays?: readonly string[];
  /** after an accepted create, go to `${next}/${launchId}` */
  next?: string;
  /** the form's accessible name */
  label: string;
}) {
  const router = useRouter();
  const [state, submit, pending] = useActionState(async (_: Result, form: FormData) => (await action(toInput(form, arrays))) as Result, null);
  useEffect(() => {
    if (next && state?.code === 'OK' && state.launchId) router.push(`${next}/${state.launchId}`);
  }, [next, state, router]);
  return (
    <form action={submit} aria-label={label} className="lk-panel">
      {state?.code ? (
        <div role={state.code === 'OK' ? 'status' : 'alert'} className="lk-result" data-result={state.code}>
          <p>{resultLine(state.code)}{state.notice ? ` ${state.notice}` : ''}</p>
          {(state.details ?? []).length > 0 && (
            <ul className="lk-reasons">
              {state.details!.map((d) => <li key={d.code}>{detailLine(d)}</li>)}
            </ul>
          )}
        </div>
      ) : state?.error ? (
        <p role="alert">{state.error}</p>
      ) : state?.notice ? (
        <p role="status">{state.notice}</p>
      ) : null}
      <fieldset disabled={pending}>{children}</fieldset>
    </form>
  );
}
