import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const lockPath = process.env.LOCKFILE_PATH || path.join(projectRoot, 'package-lock.json');

const isPatched = (version) => {
  const [major = 0, minor = 0, patch = 0] = String(version)
    .split('.')
    .map((part) => Number.parseInt(part, 10) || 0);

  // GHSA-mxfr-rg9v-vp3c / CVE-2026-144303 is fixed in websocket-driver 0.8.3.
  return major > 0 || minor > 8 || (minor === 8 && patch >= 3);
};

let lock;

try {
  lock = JSON.parse(readFileSync(lockPath, 'utf8'));
} catch (error) {
  console.error(`[security] Could not read ${lockPath}: ${error.message}`);
  process.exit(1);
}

const packages = lock.packages || {};
const entries = Object.entries(packages).filter(
  ([name]) =>
    name === 'node_modules/websocket-driver' ||
    name.endsWith('/node_modules/websocket-driver')
);

const vulnerable = entries.filter(([, metadata]) => !isPatched(metadata.version));

if (vulnerable.length > 0) {
  console.error(
    '[security] Vulnerable websocket-driver version(s) found. Upgrade to >= 0.8.3:'
  );

  for (const [name, metadata] of vulnerable) {
    console.error(`  - ${name}: ${metadata.version}`);
  }

  process.exit(1);
}

if (entries.length === 0) {
  console.log(
    '[security] websocket-driver is not in the dependency tree (safe; the vulnerable CRA chain is gone).'
  );
} else {
  console.log('[security] websocket-driver is present at a patched version (>= 0.8.3).');
}
