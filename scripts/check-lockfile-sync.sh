#!/usr/bin/env bash

set -euo pipefail

dependency_fields_changed() {
  local package_path="$1"
  PACKAGE_PATH="$package_path" node <<'NODE'
const { execSync } = require('node:child_process')

const pkgPath = process.env.PACKAGE_PATH
const trackedKeys = [
  'dependencies',
  'devDependencies',
  'optionalDependencies',
  'peerDependencies',
  'bundleDependencies',
  'bundledDependencies',
  'overrides',
]

function readJsonFromGit(spec) {
  try {
    const content = execSync(`git show ${spec}`, { encoding: 'utf8' })
    return JSON.parse(content)
  } catch {
    return null
  }
}

function stable(value) {
  return JSON.stringify(value ?? null)
}

const stagedPkg = readJsonFromGit(`:${pkgPath}`)
const headPkg = readJsonFromGit(`HEAD:${pkgPath}`)

if (!stagedPkg) {
  process.stdout.write('changed')
  process.exit(0)
}

const changed = trackedKeys.some((key) => stable(headPkg?.[key]) !== stable(stagedPkg?.[key]))
process.stdout.write(changed ? 'changed' : 'unchanged')
NODE
}

verify_lockfile_sync() {
  local package_file="$1"
  local lock_file="$2"
  local install_cmd="$3"

  if git diff --cached --name-only -- "$package_file" | grep -q "^${package_file}$"; then
    if ! git diff --cached --name-only -- "$lock_file" | grep -q "^${lock_file}$"; then
      if [[ "$(dependency_fields_changed "$package_file")" == "changed" ]]; then
        echo "Error: dependency fields in $package_file changed, but $lock_file is not staged."
        echo "Run '$install_cmd' (or '$install_cmd --package-lock-only') and stage both files."
        exit 1
      fi
    fi
  fi
}

verify_lockfile_sync "package.json" "package-lock.json" "npm install"
verify_lockfile_sync "apps/mobile/package.json" "apps/mobile/package-lock.json" "npm install --prefix apps/mobile"
