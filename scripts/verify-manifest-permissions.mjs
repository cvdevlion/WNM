import { readFile } from "node:fs/promises"
import path from "node:path"
import process from "node:process"

const workspaceRoot = process.cwd()
const snapshotPath = path.join(workspaceRoot, "scripts", "snapshots", "manifest-permissions.json")
const targets = ["chrome-mv3", "edge-mv3", "firefox-mv3"]

const sortStrings = (values = []) => [...values].sort((left, right) => left.localeCompare(right))

function normalizeManifest(manifest) {
  return {
    permissions: sortStrings(manifest.permissions),
    hostPermissions: sortStrings(manifest.host_permissions),
    contentScripts: (manifest.content_scripts ?? []).map((contentScript) => ({
      js: sortStrings(contentScript.js),
      matches: sortStrings(contentScript.matches),
      runAt: contentScript.run_at ?? "document_idle",
      world: contentScript.world ?? "ISOLATED",
    })),
  }
}

const expected = JSON.parse(await readFile(snapshotPath, "utf8"))
const actual = {}

for (const target of targets) {
  const manifestPath = path.join(workspaceRoot, ".output", target, "manifest.json")
  let manifest
  try {
    manifest = JSON.parse(await readFile(manifestPath, "utf8"))
  } catch (error) {
    throw new Error(`Missing or invalid ${target} build manifest at ${manifestPath}`, {
      cause: error,
    })
  }
  actual[target] = normalizeManifest(manifest)
}

if (JSON.stringify(actual) !== JSON.stringify(expected)) {
  process.stderr.write(
    `Manifest permission surface changed. Review the change and update ${snapshotPath} only if it is intentional.\n\nExpected:\n${JSON.stringify(expected, null, 2)}\n\nActual:\n${JSON.stringify(actual, null, 2)}\n`,
  )
  process.exitCode = 1
} else {
  process.stdout.write(`Manifest permission snapshot verified for ${targets.join(", ")}.\n`)
}
