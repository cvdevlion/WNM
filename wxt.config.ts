import fs from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"
import process from "node:process"
import { defineConfig } from "wxt"

const WXT_API_KEY_PATTERN = /^WXT_.*API_KEY/
const ALLOWED_BUNDLED_API_KEYS = new Set<string>()
const MANIFEST_ONLY_LOCALE_KEYS = new Set(["extName", "extDescription"])

interface LocaleTree {
  [key: string]: string | LocaleTree
}

function convertPlaceholders(value: string): string {
  return value.replace(/\$\$|\$(\d)/g, (_match, digit: string | undefined) =>
    digit === undefined ? "$" : `{{${Number(digit) - 1}}}`,
  )
}

function convertLocaleTree(node: LocaleTree): LocaleTree {
  const out: LocaleTree = {}
  for (const [key, val] of Object.entries(node)) {
    out[key] = typeof val === "string" ? convertPlaceholders(val) : convertLocaleTree(val)
  }
  return out
}

function loadJsYaml(): { load: (input: string) => unknown } {
  const requireFromRoot = createRequire(import.meta.url)
  const yamlPluginPath = requireFromRoot.resolve("@modyfi/vite-plugin-yaml")
  const requireFromYamlPlugin = createRequire(yamlPluginPath)
  return requireFromYamlPlugin("js-yaml") as { load: (input: string) => unknown }
}

// See https://wxt.dev/api/config.html
export default defineConfig({
  srcDir: "src",
  imports: false,
  // First-release surfaces: page translation plus focused selection and
  // input-box translation.
  filterEntrypoints: [
    "background",
    "host",
    "input-injector",
    "options",
    "popup",
    "selection",
  ],
  modules: ["@wxt-dev/module-react", "@wxt-dev/i18n/module"],
  manifestVersion: 3,
  manifest: ({ mode, browser }) => ({
    name: "__MSG_extName__",
    description: "__MSG_extDescription__",
    default_locale: "en",
    // Fixed extension ID for development
    ...(mode === "development" &&
      (browser === "chrome" || browser === "edge") && {
        key: "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAw2KhiXO2vySZtPu5pNSbyKhYavh8Be7gXmCZt8aJf6tQ/L3JK0qzL+3JSc/o20td3Jw+B2Dcw+EI93NAZr24xKnTNXQiJpuIuHb8xLXD0Ra/HrTVi4TJIhPdESogoG4uL6CD/F3TxfZJ2trX4Bt9cdAw1RGGeU+xU0g+YFfEka4ZUCpFAmTEw9H3/DU+nCp8yGaJWyiVgCTcFe38GZKEPt0iMJkTw956wz/iiafLx0pNG/RaztG9cAPoQOD2+SMFaeQ+b/G4OG17TYhzb09AhNBl6zSJ3jTKHSwuedCFwCce8Q/EchJfQZv71mjAE97bzwvkDYPCLj31Z5FE8HntMwIDAQAB",
      }),
    permissions: ["storage", "tabs", "alarms", "scripting", "webNavigation", "contextMenus"],
    host_permissions: [
      "*://*/*", // Required for scripting.executeScript in any frame
    ],
    // Allow images/SVGs and runtime i18n locale JSONs to be loaded from extension URLs.
    web_accessible_resources: [
      {
        resources: [
          "assets/*.png",
          "assets/*.svg",
          "assets/*.webp",
          "icon/*.png",
          "locales/*.json",
        ],
        matches: ["*://*/*", "file:///*"],
      },
    ],
    // Firefox-specific settings for MV3
    ...(browser === "firefox" && {
      content_security_policy: {
        extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self';",
      },
      browser_specific_settings: {
        gecko: {
          id: "{bd311a81-4530-4fcc-9178-74006155461b}",
          strict_min_version: "112.0",
          data_collection_permissions: {
            required: ["none"],
            optional: [],
          },
        },
      },
    }),
  }),
  zip: {
    includeSources: ["**/*"],
    excludeSources: ["docs/**/*", "assets/**/*", "repos/**/*"],
  },
  hooks: {
    // Emit pre-converted i18next JSON bundles into `locales/<lng>.json` so
    // content scripts & UI load only the active locale instead of duplicating
    // all 9 YAML files inside every bundle.
    "build:publicAssets": (_wxt, assets) => {
      const yaml = loadJsYaml()
      const localesDir = path.resolve(process.cwd(), "src/locales")
      for (const file of fs.readdirSync(localesDir)) {
        if (!file.endsWith(".yml")) continue
        const locale = file.replace(/\.yml$/, "")
        const raw = fs.readFileSync(path.join(localesDir, file), "utf8")
        const parsed = yaml.load(raw) as LocaleTree
        const converted = convertLocaleTree(parsed)
        assets.push({
          relativeDest: `locales/${locale}.json`,
          contents: JSON.stringify(converted),
        })
      }
    },
    // `_locales/*/messages.json` is ONLY read by the browser for manifest
    // `__MSG_extName__` / `__MSG_extDescription__`. Trim all other keys to
    // avoid shipping ~800 KB of unused duplicate strings.
    "build:done": (wxt) => {
      const localesOutDir = path.join(wxt.config.outDir, "_locales")
      if (!fs.existsSync(localesOutDir)) return
      for (const entry of fs.readdirSync(localesOutDir, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue
        const messagesPath = path.join(localesOutDir, entry.name, "messages.json")
        if (!fs.existsSync(messagesPath)) continue
        const messages = JSON.parse(fs.readFileSync(messagesPath, "utf8")) as Record<
          string,
          unknown
        >
        const trimmed: Record<string, unknown> = {}
        for (const key of MANIFEST_ONLY_LOCALE_KEYS) {
          if (key in messages) {
            trimmed[key] = messages[key]
          }
        }
        fs.writeFileSync(messagesPath, JSON.stringify(trimmed), "utf8")
      }
    },
    "vite:build:extendConfig": (entrypoints, viteConfig) => {
      const entrypoint = entrypoints.length === 1 ? entrypoints[0] : undefined
      if (entrypoint?.type !== "content-script") return

      const output = viteConfig.build?.rollupOptions?.output
      if (!output) return

      for (const outputOptions of Array.isArray(output) ? output : [output]) {
        outputOptions.assetFileNames = (assetInfo) =>
          assetInfo.names.some((name) => name.endsWith(".css"))
            ? `content-scripts/${entrypoint.name}.[ext]`
            : "assets/[name]-[hash].[ext]"
      }
    },
  },
  dev: {
    server: {
      port: 3333,
      strictPort: false,
    },
  },
  vite: (configEnv) => ({
    resolve: {
      // CodeMirror breaks with "Unrecognized extension value in extension set"
      // if the bundle contains more than one copy of these packages (#1782).
      dedupe: [
        "@codemirror/state",
        "@codemirror/view",
        "@codemirror/language",
        "@codemirror/lint",
        "@codemirror/autocomplete",
        "@codemirror/search",
        "@codemirror/commands",
        "@lezer/common",
      ],
    },
    plugins: [
      ...(configEnv.mode === "production"
        ? [
            {
              name: "check-api-key-env",
              buildStart() {
                const apiKeyVars = Object.keys(process.env)
                  .filter((key) => WXT_API_KEY_PATTERN.test(key))
                  .filter((key) => !ALLOWED_BUNDLED_API_KEYS.has(key))

                if (apiKeyVars.length > 0) {
                  throw new Error(
                    `\n\nFound WXT_*_API_KEY environment variables that may be bundled:\n` +
                      `${apiKeyVars.map((k) => `   - ${k}`).join("\n")}\n\n` +
                      `Please unset these variables before building for production.\n`,
                  )
                }
              },
            },
          ]
        : []),
    ],
  }),
})
