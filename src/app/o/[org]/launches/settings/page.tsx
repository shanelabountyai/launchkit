import Link from 'next/link';
import { requireOrg } from '@/core/authz/guards';
import { can } from '@/core/authz/permissions';
import { saveLaunchConfig, uploadTemplate } from '../actions';
import { EventForm } from '../forms';
import { CONFIG_KINDS, launchDocuments } from '../store';
import { Refusal, guarded } from '../ui';

export const metadata = { title: 'Templates and configuration' };

const KIND_NAME: Record<(typeof CONFIG_KINDS)[number], string> = {
  readiness_rules: 'Readiness rules (severity per reason)',
  decision_policy: 'Decision policy',
  assist: 'Assist (saving one turns the status draft on)',
  edge: 'Day settings (UTC offset; an optional as_of day pins every page)',
};

// Templates and configuration (PHASE-3-PLAN 3.7): the current version of each template and configuration document,
// with every stored version's SHA-256, and (for owners and admins) upload of a whole validated JSON document as the
// next version. A launch keeps the versions it was created with (D-043).
export default async function Settings({ params }: { params: Promise<{ org: string }> }) {
  const ctx = await requireOrg((await params).org);
  const r = await guarded(() => launchDocuments(ctx));
  if (!r.ok) return <Refusal title="Templates and configuration" message={r.message} />;
  const { templates, configs } = r.value;
  const manage = can(ctx.role, 'org.update');
  const versions = (vs: { version: number; sha256: string; createdAt: string }[], builtIn: boolean) =>
    builtIn ? <p className="lk-muted">The built-in illustrative document; the org has stored no version yet.</p> : (
      <ul className="lk-list">
        {vs.map((x) => <li key={x.version}>version {x.version} · saved <time dateTime={x.createdAt}>{x.createdAt.slice(0, 10)}</time> · SHA-256 <code className="lk-doc">{x.sha256.slice(0, 12)}…</code></li>)}
      </ul>
    );

  return (
    <main>
      <p className="lk-note"><Link href={`/o/${ctx.slug}/launches`}>All launches</Link></p>
      <h1>Templates and configuration</h1>
      <p>Rules are data. Every value here is illustrative unless your org saved its own. A new version never changes a launch that already exists: each launch keeps the versions it was created with.</p>

      <h2>Templates</h2>
      {templates.map((t) => (
        <section key={t.key} className="lk-panel" aria-labelledby={`t-${t.key}`}>
          <h3 id={`t-${t.key}`}>{t.key}</h3>
          {versions(t.versions, t.builtIn)}
          <details>
            <summary>Show the current document</summary>
            <pre className="lk-doc">{JSON.stringify(t.current, null, 2)}</pre>
          </details>
        </section>
      ))}

      <h2>Configuration</h2>
      {configs.map((c) => (
        <section key={c.kind} className="lk-panel" aria-labelledby={`c-${c.kind}`}>
          <h3 id={`c-${c.kind}`}>{KIND_NAME[c.kind]}</h3>
          {versions(c.versions, c.builtIn)}
          <details>
            <summary>Show the current document</summary>
            <pre className="lk-doc">{JSON.stringify(c.current, null, 2)}</pre>
          </details>
        </section>
      ))}

      {manage ? (
        <>
          <h2>Upload a template</h2>
          <p>A whole template document (PRD 5.1). It is checked for duplicate keys, unknown workstreams or tasks, cycles and duplicate gate offsets, and must carry the key&rsquo;s next version number.</p>
          <EventForm action={uploadTemplate.bind(null, ctx.slug)} label="Upload a template">
            <label>Template JSON <textarea name="doc" required rows={8} className="lk-doc" /></label>
            <button type="submit" className="lk-primary">Upload template</button>
          </EventForm>

          <h2>Save configuration</h2>
          <EventForm action={saveLaunchConfig.bind(null, ctx.slug)} label="Save configuration">
            <p><label>Kind <select name="kind">{CONFIG_KINDS.map((k) => <option key={k} value={k}>{KIND_NAME[k]}</option>)}</select></label></p>
            <label>Document JSON <textarea name="doc" required rows={8} className="lk-doc" /></label>
            <button type="submit" className="lk-primary">Save as the next version</button>
          </EventForm>
        </>
      ) : (
        <p>Only an owner or admin uploads templates and saves configuration.</p>
      )}
    </main>
  );
}
