import { redirect } from 'next/navigation';
import { requireOrg } from '@/core/authz/guards';

// The org's home is its launch list (PHASE-3-PLAN 3.1).
export default async function OrgHome({ params }: { params: Promise<{ org: string }> }) {
  const ctx = await requireOrg((await params).org);
  redirect(`/o/${ctx.slug}/launches`);
}
