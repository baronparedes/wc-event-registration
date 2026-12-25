#!/usr/bin/env node
import libCoverage from 'istanbul-lib-coverage';
import libReport from 'istanbul-lib-report';
import reports from 'istanbul-reports';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

const THRESHOLDS = {
  statements: 90,
  branches: 85,
  functions: 90,
  lines: 90,
};

function findCoverageFiles(dir) {
  const results = [];
  if (!existsSync(dir)) return results;

  for (const entry of readdirSync(dir)) {
    const fullPath = path.join(dir, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      results.push(...findCoverageFiles(fullPath));
    } else if (entry === 'coverage-final.json') {
      results.push(fullPath);
    }
  }
  return results;
}

const shardsDir = process.argv[2] || 'coverage-shards';
const outDir = process.argv[3] || 'coverage';

const files = findCoverageFiles(shardsDir);
if (files.length === 0) {
  console.error(`❌ No coverage-final.json files found under "${shardsDir}".`);
  process.exit(1);
}

const coverageMap = libCoverage.createCoverageMap({});
for (const file of files) {
  const data = JSON.parse(readFileSync(file, 'utf8'));
  coverageMap.merge(data);
}

mkdirSync(outDir, { recursive: true });

const context = libReport.createContext({
  dir: outDir,
  coverageMap,
});

for (const reporterName of ['text-summary', 'html', 'json-summary']) {
  reports.create(reporterName).execute(context);
}

const summary = coverageMap.getCoverageSummary();
let failed = false;

for (const [metric, minPct] of Object.entries(THRESHOLDS)) {
  const actual = summary[metric].pct;
  if (typeof actual !== 'number' || actual < minPct) {
    console.error(`❌ Coverage threshold for ${metric} (${minPct}%) not met: ${actual}%`);
    failed = true;
  }
}

if (failed) {
  process.exit(1);
}

console.log(
  `\n✅ Merged ${files.length} coverage shard(s) into "${outDir}" and verified all thresholds.`,
);
