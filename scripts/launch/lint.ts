// launch:lint — fails on a forbidden import or token under src/lib/launch/ (CLAUDE.md non-negotiables 1 and 2).
// Adapted from intake-sla's desk:lint.
// Walks the TypeScript syntax tree, so comments, strings and regex literals cannot trip it or hide from it.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

const DIR = process.argv[2] ?? 'src/lib/launch';
const IDENTIFIERS = new Set(['Date', 'parseFloat', 'toFixed', 'fetch', 'require']);
const MEMBERS = new Set(['Math.random', 'process.env', 'Number.EPSILON', 'Number.parseFloat']);
const BANNED_TEXT = /prisma|@\/(core|modules|app)\b|anthropic|openai/i;
// The one place allowed to divide (PRD section 3 rule 2): num.ts, function idiv.
const DIVISION_HOME = { file: 'num.ts', fn: 'idiv' };

const problems: string[] = [];
const files = readdirSync(DIR).filter((f) => f.endsWith('.ts')).sort();

for (const f of files) {
  const path = join(DIR, f);
  const src = readFileSync(path, 'utf8');
  const sf = ts.createSourceFile(path, src, ts.ScriptTarget.Latest, true);
  const at = (n: ts.Node) => `${path}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`;
  if (BANNED_TEXT.test(src)) problems.push(`${path}: names prisma, @/core, @/modules, @/app or a model provider`);

  const insideIdiv = (n: ts.Node): boolean => {
    for (let p: ts.Node | undefined = n; p; p = p.parent) {
      if (ts.isFunctionDeclaration(p) && p.name?.text === DIVISION_HOME.fn) return f === DIVISION_HOME.file;
    }
    return false;
  };

  const visit = (n: ts.Node) => {
    if ((ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier)) {
      const spec = n.moduleSpecifier.text;
      if (spec !== 'zod' && !/^\.\/[\w-]+(\.js)?$/.test(spec)) problems.push(`${at(n)}: import '${spec}'`);
    }
    if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword) problems.push(`${at(n)}: dynamic import`);
    if (ts.isIdentifier(n) && IDENTIFIERS.has(n.text)) problems.push(`${at(n)}: ${n.text}`);
    if (ts.isPropertyAccessExpression(n)) {
      const name = `${n.expression.getText(sf)}.${n.name.text}`;
      if (MEMBERS.has(name)) problems.push(`${at(n)}: ${name}`);
    }
    if (ts.isNumericLiteral(n) && /[.eE]/.test(n.getText(sf))) problems.push(`${at(n)}: non-integer numeric literal ${n.getText(sf)}`);
    if (
      ts.isBinaryExpression(n) &&
      (n.operatorToken.kind === ts.SyntaxKind.SlashToken || n.operatorToken.kind === ts.SyntaxKind.SlashEqualsToken) &&
      !insideIdiv(n)
    ) {
      problems.push(`${at(n)}: '/' outside idiv`);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
}

for (const p of problems) console.log(p);
console.log(`launch:lint: ${files.length} files under ${DIR}, ${problems.length} problems`);
process.exit(problems.length ? 1 : 0);
