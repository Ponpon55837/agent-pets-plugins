#!/usr/bin/env node
// Keeps scripts/vendor/agent-pets/ a byte-for-byte copy of the Agent Pets manifest and
// panel-theme validator at one pinned app commit (scripts/vendor/agent-pets/vendor.json).
// The files are the runtime-import closure of what validate-catalog.mjs imports from the
// vendor folder, computed at that commit; vendor.json records the result, never a wish list.
//
//   node scripts/sync-app-rules.mjs
//       checks the vendored files against the hashes in vendor.json (exit 1 on drift)
//   node scripts/sync-app-rules.mjs --app <agent-pets checkout>
//       also compares them, and the closure, with the pinned commit, and warns when the
//       checkout's HEAD changed any of them since
//   node scripts/sync-app-rules.mjs --app <agent-pets checkout> --commit <rev>
//       copies the closure at <rev>, removes files that left it, and pins vendor.json to
//       <rev>'s full hash and its package.json version
//
// Files are read with `git show <commit>:<path>`, so uncommitted edits are never vendored.

import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import {
  VENDOR_DIR,
  VENDOR_FILE,
  readVendorManifest,
  runtimeImportClosure,
  sha256Hex,
  vendorEntries,
  vendoredDrift,
} from './lib/app-rules.mjs'

function die(message) {
  console.error(`error: ${message}`)
  process.exit(1)
}

let options
try {
  ({ values: options } = parseArgs({ options: { app: { type: 'string' }, commit: { type: 'string' } }, strict: true }))
} catch (cause) {
  die(`${cause.message}\nusage: node scripts/sync-app-rules.mjs [--app <agent-pets checkout> [--commit <rev>]]`)
}
if (options.commit && !options.app) die('--commit needs --app')

const manifest = readVendorManifest()
// The checkout's own git config applies, but never GIT_* variables from this shell.
const gitEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')))
const git = (app, args) => execFileSync('git', ['-C', app, ...args], { env: gitEnv, maxBuffer: 16 * 1024 * 1024 })
const showAt = (app, commit, path) => git(app, ['show', `${commit}:${path}`])
const closureAt = (app, commit) => runtimeImportClosure(vendorEntries(), path => showAt(app, commit, path).toString())

if (!options.app) {
  const drift = vendoredDrift(manifest)
  if (drift.length) die(`vendored app rules were edited:\n  ${drift.join('\n  ')}`)
  console.log(`ok: ${manifest.files.length} files match vendor.json (app ${manifest.commit.slice(0, 12)})`)
  process.exit(0)
}

const app = resolve(options.app)
if (!options.commit) {
  const problems = vendoredDrift(manifest)
  const listed = new Set(manifest.files.map(file => file.path))
  const closure = new Set(closureAt(app, manifest.commit))
  for (const path of closure.difference(listed)) problems.push(`${path}: imported at ${manifest.commit.slice(0, 12)} but not vendored`)
  for (const path of listed.difference(closure)) problems.push(`${path}: vendored but no longer imported`)
  for (const file of manifest.files) {
    if (!showAt(app, manifest.commit, file.path).equals(readFileSync(resolve(VENDOR_DIR, file.path)))) {
      problems.push(`${file.path}: differs from the app at ${manifest.commit.slice(0, 12)}`)
    }
  }
  if (problems.length) die(`drift:\n  ${problems.join('\n  ')}`)
  console.log(`ok: vendored rules equal app ${manifest.commit.slice(0, 12)}`)
  const head = git(app, ['rev-parse', 'HEAD']).toString().trim()
  if (head !== manifest.commit) {
    const changed = manifest.files.filter(file => !showAt(app, head, file.path).equals(showAt(app, manifest.commit, file.path)))
    if (changed.length) console.warn(`warning: app HEAD ${head.slice(0, 12)} changed ${changed.map(file => file.path).join(', ')}; re-sync with --commit HEAD`)
  }
  process.exit(0)
}

// A revision name only: no option or path syntax can reach git.
if (!/^[A-Za-z0-9][A-Za-z0-9._/~^-]{0,127}$/.test(options.commit)) die('--commit must be a revision name or hash')
const commit = git(app, ['rev-parse', '--verify', '--end-of-options', `${options.commit}^{commit}`]).toString().trim()
if (!/^[0-9a-f]{40}$/.test(commit)) die(`cannot resolve ${options.commit}`)
const appVersion = JSON.parse(showAt(app, commit, 'package.json').toString()).version
const closure = closureAt(app, commit)
const kept = new Set(closure)
for (const file of manifest.files) if (!kept.has(file.path)) rmSync(resolve(VENDOR_DIR, file.path))
const files = closure.map(path => {
  const bytes = showAt(app, commit, path)
  const target = resolve(VENDOR_DIR, path)
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, bytes)
  return { path, sha256: sha256Hex(bytes) }
})
writeFileSync(VENDOR_FILE, `${JSON.stringify({ repository: manifest.repository, licence: manifest.licence, commit, appVersion, files }, null, 2)}\n`)
// A new runtime import in the app would fail here rather than in CI.
await import(resolve(VENDOR_DIR, 'electron/plugin-manifest.ts'))
console.log(`pinned ${files.length} files to app ${appVersion} (${commit})`)
