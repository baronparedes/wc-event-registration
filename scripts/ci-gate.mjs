#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';

const ANSI_ESCAPE = String.fromCharCode(0x1b);
const ANSI_REGEX = new RegExp(`${ANSI_ESCAPE}\\[[0-9;]*[a-zA-Z]`, 'g');
const stripAnsi = (str) => (str ? str.replace(ANSI_REGEX, '') : '');

const parallelPhaseSteps = [
  {
    name: 'Formatting (prettier)',
    cmd: 'npm run format:check',
  },
  {
    name: 'Linting (eslint)',
    cmd: 'npm run lint',
  },
  {
    name: 'TypeScript & App Build',
    cmd: 'npm run build:agent',
  },
  ...(existsSync('apps/mobile/node_modules')
    ? [
        {
          name: 'Mobile TypeScript',
          cmd: 'npm run mobile:check',
        },
      ]
    : []),
  {
    name: 'Tooling Unit Tests (node:test)',
    cmd: 'npm run test:tools',
  },
  {
    name: 'Edge Functions (lint, check, test & coverage)',
    cmd: 'npm run ci:edge 2>&1',
  },
];

const reactTestStep = {
  name: 'React Unit Tests & Coverage',
  cmd: 'npm run test:coverage -- --reporter=agent',
};

function runStepAsync(step) {
  const startTime = Date.now();

  return new Promise((resolve) => {
    const child = spawn(step.cmd, {
      shell: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, CI: 'true' },
    });

    let stdout = '';
    let stderr = '';

    child.stdout.setEncoding('utf8').on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr.setEncoding('utf8').on('data', (chunk) => {
      stderr += chunk;
    });

    child.on('error', (error) => {
      resolve({
        step,
        duration: ((Date.now() - startTime) / 1000).toFixed(1),
        status: 1,
        error,
        stdout,
        stderr,
      });
    });

    child.on('close', (status) => {
      resolve({
        step,
        duration: ((Date.now() - startTime) / 1000).toFixed(1),
        status: status ?? 1,
        stdout,
        stderr,
      });
    });
  });
}

function printStepOutput(result) {
  const { step, duration, status, stdout, stderr, error } = result;
  if (error || status !== 0) {
    console.error(`❌ ${step.name} failed (${duration}s)\n`);
    if (stdout?.trim()) console.error(stdout.trim());
    if (stderr?.trim()) console.error(stderr.trim());
    if (error) console.error(error.message);
    return false;
  }

  console.log(`✅ ${step.name} (${duration}s)`);

  // Print React coverage summary if present
  if (stdout && stdout.includes('Coverage summary')) {
    const match = stdout.match(/={3,}\s*Coverage summary\s*={3,}[\s\S]*?={3,}/);
    if (match) {
      console.log(`\n${match[0].trim()}\n`);
    }
  }

  // Print Edge Functions summary if present
  if (stdout && (stdout.includes('coverage-edge') || stdout.includes('All files'))) {
    const cleanOutput = stripAnsi(stdout);
    const lines = cleanOutput.split(/\r?\n/);
    const testResultLine = lines.find(
      (l) => l.includes('passed') && l.includes('failed') && l.includes('ok'),
    );
    const allFilesLine = lines.find((l) => l.trim().startsWith('| All files'));
    const headerLine = lines.find((l) => l.trim().startsWith('| File') && l.includes('Line %'));

    if (testResultLine || allFilesLine) {
      console.log('\n========================= Edge Functions Summary =========================');
      if (testResultLine) {
        console.log(`Tests:    ${testResultLine.trim()}`);
      }
      if (headerLine && allFilesLine) {
        console.log(`\n${headerLine.trim()}`);
        console.log(
          '| ---------------------------------------------------- | -------- | ---------- | ------ |',
        );
        console.log(`${allFilesLine.trim()}`);
      } else if (allFilesLine) {
        console.log(`Coverage: ${allFilesLine.trim()}`);
      }
      console.log('==========================================================================\n');
    }

    if (allFilesLine) {
      const parts = allFilesLine
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean);
      const branchPct = parseFloat(parts[1]);
      const linePct = parseFloat(parts[3]);
      const EDGE_THRESHOLD = 80.0;
      if (!Number.isNaN(branchPct) && !Number.isNaN(linePct)) {
        if (branchPct < EDGE_THRESHOLD || linePct < EDGE_THRESHOLD) {
          console.error(
            `❌ Edge Functions coverage is below ${EDGE_THRESHOLD}% threshold (Branch: ${branchPct}%, Line: ${linePct}%)\n`,
          );
          return false;
        }
      }
    }
  }

  return true;
}

const gateStart = Date.now();
console.log('🚀 Running CI Gate Checks...\n');
console.log(`⏳ Phase 1: Running ${parallelPhaseSteps.length} independent checks in parallel...\n`);

const phase1Results = await Promise.all(parallelPhaseSteps.map((step) => runStepAsync(step)));
let allOk = true;
for (const result of phase1Results) {
  if (!printStepOutput(result)) {
    allOk = false;
  }
}

if (!allOk) {
  process.exit(1);
}

console.log(`\n⏳ Phase 2: ${reactTestStep.name}...`);
const reactResult = await runStepAsync(reactTestStep);
if (!printStepOutput(reactResult)) {
  process.exit(1);
}

const totalDuration = ((Date.now() - gateStart) / 1000).toFixed(1);
console.log(`🎉 CI Gate passed successfully in ${totalDuration}s!\n`);
