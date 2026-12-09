#!/usr/bin/env node
// Keep npm commands portable without requiring a "python3" alias on Windows.
'use strict';
const { spawnSync } = require('node:child_process');

const args = process.argv.slice(2);
if (!args.length) {
  console.error('Usage: node scripts/python.cjs <Python script> [arguments]');
  process.exit(2);
}

const candidates = process.platform === 'win32'
  ? [['py', '-3'], ['python'], ['python3']]
  : [['python3'], ['python']];

for (const [command, ...prefix] of candidates) {
  const probe = spawnSync(command, [
    ...prefix, '-c', 'import sys; sys.exit(0 if sys.version_info[0] == 3 else 1)',
  ], { stdio: 'ignore', timeout: 10000, windowsHide: true });
  if (probe.error || probe.status !== 0) continue;

  const result = spawnSync(command, [...prefix, ...args], { stdio: 'inherit' });
  if (result.error) console.error(`Could not run Python: ${result.error.message}`);
  process.exit(result.status ?? 1);
}

console.error('Python 3 was not found. Install Python 3, reopen your terminal, and try again.');
process.exit(1);
