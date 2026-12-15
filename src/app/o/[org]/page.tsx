import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireOrg } from '@/core/authz/guards';

// The org's home is its launch list (PHASE-3-PLAN 3.1). The scorekeeper role has no launch access (PRD 13), so it keeps
// the template's empty state instead of landing on a refusal.
export default async function OrgHome({ params }: { params: Promise<{ org: string }> }) {
  const ctx = await requireOrg((await params).org);
  if (ctx.role !== 'scorekeeper') redirect(`/o/${ctx.slug}/launches`);
  return (
    <main>
      <h1>Nothing here yet</h1>
      <p>Your role in this org has no launch access. <Link href={`/o/${ctx.slug}/settings/members`}>See the members</Link>.</p>
    </main>
  );
}
