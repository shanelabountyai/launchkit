import { moduleExportTables } from '@/app/modules';
import type { ExportTable } from '@/core/tenancy/export';

// Clone-owned (v1.6.0), like org-hooks.ts: which tables a data export holds beyond the template's core ones
// (addendum §5). Add one entry per org-owned table, selecting only columns that are safe to hand over: never a
// sealed column, token hash or recovery code (INV-34 scans the output). Every query runs inside withOrg.
//   { name: 'Booking', rows: (tx, orgId) => tx.booking.findMany({ where: { orgId }, select: { id: true, startsAt: true } }) },
export const exportTables: readonly ExportTable[] = [
  ...moduleExportTables,
  // launchkit (Phase 2). None holds a sealed column or a token hash.
  { name: 'Launch', rows: (tx, orgId) => tx.launch.findMany({ where: { orgId }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] }) },
  { name: 'LaunchEvent', rows: (tx, orgId) => tx.launchEvent.findMany({ where: { orgId }, orderBy: [{ launchId: 'asc' }, { seq: 'asc' }] }) },
  { name: 'LaunchTemplateVersion', rows: (tx, orgId) => tx.launchTemplateVersion.findMany({ where: { orgId }, orderBy: [{ key: 'asc' }, { version: 'asc' }] }) },
  { name: 'LaunchConfigVersion', rows: (tx, orgId) => tx.launchConfigVersion.findMany({ where: { orgId }, orderBy: [{ kind: 'asc' }, { version: 'asc' }] }) },
  { name: 'LaunchPerson', rows: (tx, orgId) => tx.launchPerson.findMany({ where: { orgId }, orderBy: [{ launchId: 'asc' }, { role: 'asc' }, { userId: 'asc' }] }) },
];

// An org-owned table left out on purpose, with the reason. INV-34 fails on any model with an orgId column that is in
// neither list, so a new table cannot silently drop out of every export.
export const exportSkipped: Readonly<Record<string, string>> = {};
