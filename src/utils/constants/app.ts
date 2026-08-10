import { browser } from "#imports"

export const APP_NAME = "汪中王"
const manifest = browser.runtime.getManifest()
export const EXTENSION_VERSION = manifest.version
