/**
 * Vite resolves nothing at build time, so a component used without being
 * imported builds cleanly and throws only when that branch happens to render.
 * This walks every JSX file and reports components used but not in scope.
 *
 *   node scan-imports.mjs
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Tags that are capitalised but are not components to resolve.
 *
 * Everything else capitalised in a JSX position is a component by React's own
 * rule, so this check no longer works from a list of known names — a list only
 * ever catches the components somebody remembered to add to it, and the one
 * that breaks the page is always the new one. AgentLeaderboard shipped
 * unimported past a green run of this script for exactly that reason.
 */
const HTML_LIKE = new Set(['Fragment', 'React', 'Suspense', 'StrictMode', 'Profiler']);

function walk(dir) {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

/** Every capitalised tag opened in the file: `<Foo`, `<Foo.Bar`. */
function usedComponents(src) {
  const names = new Set();
  const re = /<([A-Z][A-Za-z0-9_]*)(?:\.[A-Za-z0-9_]+)*[\s/>]/g;
  let m;
  while ((m = re.exec(src)) !== null) names.add(m[1]);
  return names;
}

/**
 * Is this name bound anywhere in the file other than as a tag?
 *
 * Rather than enumerate the ways a name can come into scope — imported,
 * declared, destructured out of props, taken as a parameter — this strips the
 * JSX tags and asks whether the name still appears at all. A name that occurs
 * only ever as `<Name>` is bound nowhere and will throw on render; anything
 * else, including `function Stat({ Icon })`, is in scope. Erring this way
 * keeps the check quiet enough to stay in `npm run check`, which a noisy one
 * would not survive.
 */
function boundSomewhere(src, name) {
  const withoutTags = src.replace(new RegExp(`</?${name}\\b`, 'g'), '');
  return new RegExp(`\\b${name}\\b`).test(withoutTags);
}

const files = walk('src').filter((f) => f.endsWith('.jsx'));
let problems = 0;

for (const file of files) {
  const src = readFileSync(file, 'utf8');

  for (const name of usedComponents(src)) {
    if (HTML_LIKE.has(name)) continue;
    if (boundSomewhere(src, name)) continue;

    console.log(`  MISSING  ${name}  in  ${file}`);
    problems += 1;
  }
}

console.log(problems === 0 ? '✓ every component used is in scope' : `${problems} missing import(s)`);
process.exit(problems === 0 ? 0 : 1);
