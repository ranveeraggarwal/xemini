import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getBaseUrl } from './helpers.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const TIER_FILES = {
  '1': ['tier1_features.test.mjs'],
  '2': ['tier2_boundaries.test.mjs'],
  '3': ['tier3_combinations.test.mjs'],
  '4': ['tier4_workloads.test.mjs'],
  all: [
    'tier1_features.test.mjs',
    'tier2_boundaries.test.mjs',
    'tier3_combinations.test.mjs',
    'tier4_workloads.test.mjs',
  ],
};

function parseTierArg(argv) {
  let tier = 'all';
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.startsWith('--tier=')) {
      tier = arg.slice('--tier='.length);
    } else if (arg === '--tier') {
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        return null;
      }
      tier = next;
      i += 1;
    } else if (arg === '--help' || arg === '-h') {
      console.log('Usage: node tests/e2e/run.mjs [--tier=1|2|3|4|all]');
      process.exit(0);
    } else {
      return null;
    }
  }
  return Object.hasOwn(TIER_FILES, tier) ? tier : null;
}

const selectedTier = parseTierArg(process.argv.slice(2));
if (!selectedTier) {
  console.error('Invalid arguments. Expected: --tier=1|2|3|4|all (or --tier <1|2|3|4|all>)');
  process.exit(2);
}

const files = TIER_FILES[selectedTier].map((file) => path.join(__dirname, file));
const baseUrl = getBaseUrl();

const child = spawn(process.execPath, ['--test', ...files], {
  stdio: 'inherit',
  env: {
    ...process.env,
    E2E_BASE_URL: baseUrl,
  },
});

child.on('error', (err) => {
  console.error('Failed to launch test runner:', err);
  process.exit(1);
});

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 1);
});
