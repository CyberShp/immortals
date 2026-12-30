import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');

function runStep(label, cmd, args) {
  console.log(`\n=== [QA] ${label} ===`);
  const res = spawnSync(cmd, args, {
    cwd: PROJECT_ROOT,
    stdio: 'inherit',
    env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' },
  });
  if (res.status !== 0) {
    console.error(`[QA FAIL] ${label} exited with code ${res.status}`);
    process.exit(res.status || 1);
  }
}

const extraArgs = process.argv.slice(2);
runStep('Core Unit Tests (npm test)', 'npm', ['test']);
runStep('Vite Production Build (npm run build)', 'npm', ['run', 'build']);
runStep('Offline Single-File Build (npm run offline)', 'npm', ['run', 'offline']);
runStep('Static Manifest / DAG / Forbidden-Term / Offline Bundle Audit', 'node', ['tests/verify-static.mjs']);
runStep('Full Browser E2E + UI Audit + Offline + Canvas2D Fallback', 'node', [
  'tests/e2e/run-e2e.mjs',
  ...extraArgs,
]);

console.log('\n=== [QA] ALL AUTOMATED CHECKS PASSED ===');
