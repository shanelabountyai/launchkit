import Link from 'next/link';
import { requireOrg } from '@/core/authz/guards';
import { createLaunch } from '../actions';
import { EventForm } from '../forms';
import { createOptions } from '../store';
import { Refusal, guarded } from '../ui';

export const metadata = { title: 'New launch' };

// Create a launch from a template (PHASE-3-PLAN 3.1). The creator becomes the lead (PRD 4.2); the sponsor and the
// approver are picked from the org's members. The lifecycle engine judges the create event (a launch date that is not
// after today is refused with NEW_DATE_INVALID); the form only collects it. Owners and admins only (org.update).
export default async function NewLaunch({ params }: { params: Promise<{ org: string }> }) {
  const ctx = await requireOrg((await params).org);
  const r = await guarded(() => createOptions(ctx));
  if (!r.ok) return <Refusal title="New launch" message={r.message} />;
  const { templates, members } = r.value;
  const base = `/o/${ctx.slug}/launches`;
  return (
    <main>
      <p className="lk-note"><Link href={base}>All launches</Link></p>
      <h1>New launch</h1>
      <p>You will be the launch lead. The launch keeps the template version and the rules it was created with.</p>
      <EventForm action={createLaunch.bind(null, ctx.slug)} next={base} label="Create a launch">
        <p><label>Template <select name="templateKey" required defaultValue={templates[0]}>{templates.map((t) => <option key={t} value={t}>{t}</option>)}</select></label></p>
        <p><label>Name <input name="name" required maxLength={200} /></label></p>
        <p>
          <label>Kind{' '}
            <select name="kind" required defaultValue="product">
              <option value="product">product</option>
              <option value="campaign">campaign</option>
              <option value="rebrand">rebrand</option>
            </select>
          </label>
        </p>
        <p><label>Launch date <input name="launchDate" type="date" required /></label></p>
        <p><label>Sponsor <select name="sponsor" required defaultValue="">{[<option key="" value="" disabled>Choose a member</option>, ...members.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)]}</select></label></p>
        <p><label>Approver <select name="approver" required defaultValue="">{[<option key="" value="" disabled>Choose a member</option>, ...members.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)]}</select></label></p>
        <button type="submit" className="lk-primary">Create launch</button>
      </EventForm>
    </main>
  );
}
