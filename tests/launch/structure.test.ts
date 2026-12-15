import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { orgTables } from '../../scripts/rls-policies';

// PHASE-2-PLAN 2.3, Phase 2 exit criterion 1. Read from the source, so a change that breaks CLAUDE.md non-negotiable 3
// (nothing derived is stored) or 4 (the event log is append-only, state only through replay) fails here before any
// database is involved.
const schema = readFileSync('prisma/schema/launchkit.prisma', 'utf8');
const models = [...schema.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)].map(([, name = '', body = '']) => ({
  name,
  fields: body.split('\n').map((l) => /^\s*(\w+)\s+\S/.exec(l)?.[1]).filter((f): f is string => !!f && !f.startsWith('@@')),
}));
// `late` only as a word start: `templateKey` contains the letters.
const DERIVED = { test: (f: string) => /status|state|readiness|ready|due|float|critical|slack|gate/i.test(f) || /^late|Late/.test(f) };
const MODELS = ['Launch', 'LaunchEvent', 'LaunchTemplateVersion', 'LaunchConfigVersion', 'LaunchPerson'];
const STORE = 'src/app/o/[org]/launches/store.ts';

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : /\.tsx?$/.test(n) ? [join(dir, n)] : []));
const src = () => walk('src').filter((f) => !f.startsWith('src/generated/'));

describe('launchkit schema (non-negotiable 3)', () => {
  it('has the five Phase 2 models', () => expect(models.map((m) => m.name)).toEqual(MODELS));

  it('has no column whose name says it holds a derived value', () => {
    const hits = models.flatMap((m) => m.fields.filter((f) => DERIVED.test(f)).map((f) => `${m.name}.${f}`));
    expect(hits).toEqual([]);
  });

  it('the scan sees a derived column when one is there (control)', () => {
    const planted = ['state', 'status', 'readiness', 'isReady', 'dueOn', 'floatDays', 'onCriticalPath', 'slackDays', 'lateDays', 'gateStatus'];
    expect(planted.filter((f) => DERIVED.test(f))).toEqual(planted);
  });

  it('every launchkit model has a required orgId and a generated RLS policy', () => {
    const ours = orgTables().filter((t) => MODELS.includes(t.model));
    expect(ours.map((t) => [t.model, t.nullable])).toEqual(MODELS.map((m) => [m, false]));
    const sql = readdirSync('prisma/migrations')
      .map((d) => `prisma/migrations/${d}/migration.sql`)
      .filter((f) => statSync(f, { throwIfNoEntry: false })?.isFile())
      .map((f) => readFileSync(f, 'utf8'))
      .join('\n');
    for (const t of ours) {
      expect(sql).toContain(`ALTER TABLE "${t.table}" FORCE ROW LEVEL SECURITY;`);
      expect(sql).toContain(`CREATE POLICY org_isolation ON "${t.table}"`);
    }
  });

  it('every launchkit model has an export entry and a harness row', () => {
    const hooks = readFileSync('src/app/export-hooks.ts', 'utf8');
    const harness = readFileSync('tests/fixtures/app.ts', 'utf8');
    const camel = (m: string) => m[0]!.toLowerCase() + m.slice(1);
    expect(MODELS.filter((m) => !hooks.includes(`name: '${m}'`))).toEqual([]);
    expect(MODELS.filter((m) => !harness.includes(`db.${camel(m)}.create(`))).toEqual([]);
  });
});

describe('the event log is append-only and state comes only from replay (non-negotiable 4)', () => {
  const writes = (model: string) => new RegExp(`\\b${model}\\s*\\.\\s*(create|createMany|createManyAndReturn|upsert)\\b|INSERT\\s+INTO\\s+"${model[0]!.toUpperCase()}${model.slice(1)}"`, 'i');

  it(`only ${STORE} inserts a launch event`, () => {
    expect(src().filter((f) => writes('launchEvent').test(readFileSync(f, 'utf8')))).toEqual([STORE]);
  });

  it('nothing updates or deletes a launch, an event, a launch person or a document version', () => {
    const edit = /\b(launch|launchEvent|launchPerson|launchTemplateVersion|launchConfigVersion)\s*\.\s*(update|updateMany|updateManyAndReturn|upsert|delete|deleteMany)\b|(UPDATE|DELETE\s+FROM)\s+"Launch/;
    expect(src().filter((f) => edit.test(readFileSync(f, 'utf8')))).toEqual([]);
  });

  it(`${STORE} gets state from the Phase 1 replay and reads no derived value from a column`, () => {
    const store = readFileSync(STORE, 'utf8');
    expect(store).toMatch(/\breplay\(/);
    expect(store).not.toMatch(/\.state\s*=(?!=)/);
  });

  it('the migration installs the trigger on the event table, both document tables, launches and launch people', () => {
    const init = readdirSync('prisma/migrations').find((d) => d.endsWith('_launchkit_init'))!;
    const sql = readFileSync(`prisma/migrations/${init}/migration.sql`, 'utf8');
    for (const t of ['LaunchEvent', 'LaunchTemplateVersion', 'LaunchConfigVersion', 'Launch', 'LaunchPerson']) expect(sql).toMatch(new RegExp(`BEFORE UPDATE OR DELETE ON "${t}"`));
  });
});
