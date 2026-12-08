// launch:eval — every golden case, one line each, then totals. Exits 1 on any difference.
import { runAll } from './cases';

const out = runAll();
for (const o of out) {
  console.log(`${o.problems.length ? 'DIFF ' : 'match'} ${o.id.padEnd(6)} ${o.family}`);
  for (const p of o.problems) console.log(`      ${p}`);
}
const bad = out.filter((o) => o.problems.length).length;
console.log(`launch:eval: ${out.length} cases, ${out.length - bad} match, ${bad} differ`);
process.exit(bad ? 1 : 0);
