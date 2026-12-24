// The pin for the vendored Agent Pets validator (scripts/vendor/agent-pets/): the app
// commit it was copied from, that commit's app version, and the SHA-256 of every file.
// The files keep their app paths, so their relative imports resolve unchanged.
//
// Which files are vendored is not chosen by hand: it is the runtime-import closure of
// the modules validate-catalog.mjs imports from the vendor folder (runtimeImportClosure).

import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, posix, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const VENDOR_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../vendor/agent-pets')
export const VENDOR_FILE = resolve(VENDOR_DIR, 'vendor.json')
const VALIDATOR_FILE = resolve(VENDOR_DIR, '../../validate-catalog.mjs')

// A fixed shape, so an edited vendor.json cannot point a sync outside these app folders.
const VENDOR_PATH = /^(?:electron|shared|src\/types)\/(?:[a-z0-9-]+\/)*[a-z0-9-]+\.ts$/
const SEMVER_CORE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/
// The app's own alias for shared/; package.json `imports` resolves it to the vendored copy.
const SHARED_ALIAS = '#shared/'
// Static `import … from '…'`, `export … from '…'` and bare `import '…'` with a relative or
// `#alias` specifier. `import type` / `export type` are erased by type stripping, so they load nothing.
const APP_IMPORT = /^\s*(?:import|export)\s+(type\s+)?(?:[^'";]*?\sfrom\s+)?['"]((?:\.{1,2}\/|#)[^'"]+)['"]/gm

export const sha256Hex = bytes => createHash('sha256').update(bytes).digest('hex')

export function readVendorManifest() {
  const manifest = JSON.parse(readFileSync(VENDOR_FILE, 'utf8'))
  if (typeof manifest.repository !== 'string' || !/^[0-9a-f]{40}$/.test(manifest.commit ?? '')
    || !SEMVER_CORE.test(manifest.appVersion ?? '') || !Array.isArray(manifest.files) || manifest.files.length === 0) {
    throw new Error('vendor.json needs repository, a 40-hex commit, appVersion (major.minor.patch) and files')
  }
  const seen = new Set()
  for (const file of manifest.files) {
    if (!VENDOR_PATH.test(file?.path ?? '') || !/^[0-9a-f]{64}$/.test(file.sha256 ?? '') || seen.has(file.path)) {
      throw new Error(`vendor.json has a bad entry: ${JSON.stringify(file)}`)
    }
    seen.add(file.path)
  }
  return manifest
}

/** Vendored files whose bytes no longer match the SHA-256 recorded in vendor.json. */
export function vendoredDrift(manifest = readVendorManifest()) {
  return manifest.files
    .filter(file => sha256Hex(readFileSync(resolve(VENDOR_DIR, file.path))) !== file.sha256)
    .map(file => `${file.path}: SHA-256 differs from vendor.json`)
}

/** The vendor-folder paths validate-catalog.mjs imports: the roots of the closure. */
export function vendorEntries() {
  const source = readFileSync(VALIDATOR_FILE, 'utf8')
  return [...source.matchAll(/from\s+'\.\/vendor\/agent-pets\/([^']+)'/g)].map(match => match[1])
}

/**
 * Every file reachable from `entries` through runtime relative and `#shared/` imports, sorted.
 * Breadth-first search over the import graph: each file is read and scanned once,
 * so the cost is O(V + E) for V files and E import edges. `read(path)` returns a
 * file's source text; an import that leaves electron/, shared/ or src/types/ throws.
 */
export function runtimeImportClosure(entries, read) {
  const seen = new Set(entries)
  const queue = [...entries]
  for (let head = 0; head < queue.length; head += 1) {
    const from = queue[head]
    for (const [, typeOnly, specifier] of read(from).matchAll(APP_IMPORT)) {
      if (typeOnly) continue
      const path = specifier.startsWith(SHARED_ALIAS)
        ? posix.join('shared', specifier.slice(SHARED_ALIAS.length))
        : posix.join(posix.dirname(from), specifier)
      if (!VENDOR_PATH.test(path)) throw new Error(`${from} imports ${specifier}, outside electron/, shared/ and src/types/`)
      if (!seen.has(path)) {
        seen.add(path)
        queue.push(path)
      }
    }
  }
  return [...seen].sort()
}
