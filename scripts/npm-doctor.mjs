import { readFile, access } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import process from 'node:process';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

const pkg = JSON.parse(await readFile('package.json', 'utf8'));
const failures = [];
const nodeMajor = Number(process.versions.node.split('.')[0]);
if (nodeMajor < 22 || nodeMajor >= 23) failures.push(`Node.js 22.x is required; detected ${process.versions.node}.`);
const npm = spawnSync('npm', ['--version'], { encoding: 'utf8' });
if (npm.status !== 0) failures.push('npm is not available in PATH.');
else if (Number(npm.stdout.trim().split('.')[0]) < 10) failures.push(`npm 10 or newer is required; detected ${npm.stdout.trim()}.`);
const declared = { ...pkg.dependencies, ...pkg.devDependencies };
for (const name of Object.keys(declared)) {
  try { require.resolve(name); }
  catch { failures.push(`Missing dependency: ${name}. Run npm install.`); }
}
try { await access('package-lock.json'); }
catch {
  if (process.env.REQUIRE_LOCKFILE === '1') failures.push('package-lock.json is required in strict reproducible-install mode.');
  else console.warn('INFO: package-lock.json is absent locally; CI/Netlify install:ci generates it before npm ci.');
}
if (!pkg.engines?.node?.includes('22')) failures.push('package.json must declare the supported Node.js 22 runtime.');
if (failures.length) {
  console.error('ENVIRONMENT CHECK FAILED');
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}
console.log(`Environment OK: Node ${process.versions.node}, npm ${npm.stdout.trim()}, all declared packages resolvable.`);
