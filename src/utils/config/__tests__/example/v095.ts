import type { TestSeriesObject } from "./types"

/**
 * Frozen v095 fixtures. Written out in full as a snapshot.
 *
 * Delta from v094: removes out-of-scope upstream Read Frog config branches
 * (tts, videoSubtitles, floatingButton, sideContent, betaExperience,
 * language.level, and selectionToolbar custom actions/Notebase/speak).
 */
export const testSeries: TestSeriesObject = {
  "complex-config-from-v020": {
    "description": "Adds opacity to selection toolbar",
    "config": {
      "siteRules": {
        "userRules": [],
        "disabledBuiltInRules": []
      },
      "language": {
        "sourceCode": "spa",
        "targetCode": "eng"
      },
      "providersConfig": [
        {
          "id": "microsoft-translate-default",
          "enabled": true,
          "name": "Microsoft Translator",
          "provider": "microsoft-translate"
        },
        {
          "id": "google-translate-default",
          "enabled": true,
          "name": "Google Translate",
          "provider": "google-translate"
        },
        {
          "id": "openai-default",
          "enabled": true,
          "name": "OpenAI",
          "provider": "openai",
          "reasoning": "none",
          "apiKey": "sk-custom-prompt-key",
          "baseURL": "https://api.openai.com/v1",
          "model": {
            "model": "gpt-4o-mini",
            "isCustomModel": true,
            "customModel": "translate-gpt-custom"
          }
        },
        {
          "id": "deepseek-default",
          "enabled": true,
          "name": "DeepSeek",
          "provider": "deepseek",
          "reasoning": "none",
          "apiKey": "ds-custom",
          "baseURL": "https://api.custom.com/v1",
          "model": {
            "model": "deepseek-chat",
            "isCustomModel": false,
            "customModel": ""
          }
        },
        {
          "id": "google-default",
          "enabled": true,
          "name": "Gemini",
          "provider": "google",
          "reasoning": "none",
          "model": {
            "model": "gemini-2.5-pro",
            "isCustomModel": false,
            "customModel": ""
          }
        },
        {
          "id": "deeplx-default",
          "enabled": true,
          "name": "DeepLX",
          "provider": "deeplx",
          "baseURL": "https://deeplx.vercel.app/translate"
        }
      ],
      "translate": {
        "providerId": "openai-default",
        "mode": "translationOnly",
        "modeShortcut": "Alt+Shift+M",
        "enableAIContentAware": false,
        "node": {
          "enabled": true,
          "hotkey": "alt",
          "forceRetranslation": false
        },
        "page": {
          "range": "all",
          "autoTranslatePatterns": [
            "spanish-news.com",
            "elmundo.es"
          ],
          "neverAutoTranslatePatterns": [],
          "autoTranslateLanguages": [],
          "shortcut": "Alt+B",
          "preload": {
            "margin": 1000,
            "threshold": 0
          },
          "minCharactersPerNode": 0,
          "minWordsPerNode": 0,
          "enableTargetLanguageSkip": true,
          "skipLanguages": []
        },
        "customPromptsConfig": {
          "promptId": "123e4567-e89b-12d3-a456-426614174000",
          "patterns": [
            {
              "id": "123e4567-e89b-12d3-a456-426614174000",
              "name": "Technical Translation",
              "systemPrompt": "",
              "prompt": "Technical translation from Spanish to {{targetLanguage}}. Preserve technical terms and accuracy:\n{{input}}"
            }
          ]
        },
        "requestQueueConfig": {
          "capacity": 400,
          "rate": 8
        },
        "batchQueueConfig": {
          "maxCharactersPerBatch": 1000,
          "maxItemsPerBatch": 4
        },
        "translationNodeStyle": {
          "preset": "blur",
          "isCustom": false,
          "customCSS": null,
          "color": "#176e69",
          "fontFamily": "inherit"
        },
        "readingControl": {
          "enabled": true
        }
      },
      "selectionToolbar": {
        "enabled": false,
        "disabledSelectionToolbarPatterns": [],
        "opacity": 100,
        "features": {
          "translate": {
            "enabled": true,
            "providerId": "openai-default",
            "shortcut": "Alt+T"
          }
        }
      },
      "contextMenu": {
        "enabled": true
      },
      "inputTranslation": {
        "enabled": true,
        "providerId": "openai-default",
        "fromLang": "sourceCode",
        "toLang": "targetCode",
        "enableCycle": false,
        "timeThreshold": 500
      },
      "siteControl": {
        "mode": "blacklist",
        "blacklistPatterns": [],
        "whitelistPatterns": []
      },
      "languageDetection": {
        "mode": "basic",
        "providerId": "openai-default"
      },
      "uiLanguage": "auto"
    }
  },
  "config-with-llm-detection-enabled": {
    "description": "Single provider, LLM detection mode; features get enabled toggles and speak added",
    "config": {
      "siteRules": {
        "userRules": [],
        "disabledBuiltInRules": []
      },
      "language": {
        "sourceCode": "jpn",
        "targetCode": "eng"
      },
      "providersConfig": [
        {
          "id": "google-default",
          "enabled": true,
          "name": "Gemini",
          "provider": "google",
          "reasoning": "none",
          "apiKey": "goog-key",
          "model": {
            "model": "gemini-2.5-pro",
            "isCustomModel": false,
            "customModel": ""
          }
        }
      ],
      "translate": {
        "providerId": "google-default",
        "mode": "translationOnly",
        "modeShortcut": "Alt+Shift+M",
        "enableAIContentAware": false,
        "node": {
          "enabled": true,
          "hotkey": "alt",
          "forceRetranslation": false
        },
        "page": {
          "range": "all",
          "autoTranslatePatterns": [],
          "neverAutoTranslatePatterns": [],
          "autoTranslateLanguages": [],
          "shortcut": "Alt+B",
          "preload": {
            "margin": 1000,
            "threshold": 0
          },
          "minCharactersPerNode": 0,
          "minWordsPerNode": 0,
          "enableTargetLanguageSkip": true,
          "skipLanguages": []
        },
        "customPromptsConfig": {
          "promptId": null,
          "patterns": []
        },
        "requestQueueConfig": {
          "capacity": 200,
          "rate": 2
        },
        "batchQueueConfig": {
          "maxCharactersPerBatch": 1000,
          "maxItemsPerBatch": 4
        },
        "translationNodeStyle": {
          "preset": "default",
          "isCustom": false,
          "customCSS": null,
          "color": "#176e69",
          "fontFamily": "inherit"
        },
        "readingControl": {
          "enabled": true
        }
      },
      "selectionToolbar": {
        "enabled": true,
        "disabledSelectionToolbarPatterns": [],
        "opacity": 100,
        "features": {
          "translate": {
            "enabled": true,
            "providerId": "google-default",
            "shortcut": "Alt+T"
          }
        }
      },
      "contextMenu": {
        "enabled": true
      },
      "inputTranslation": {
        "enabled": true,
        "providerId": "google-default",
        "fromLang": "sourceCode",
        "toLang": "targetCode",
        "enableCycle": false,
        "timeThreshold": 500
      },
      "siteControl": {
        "mode": "blacklist",
        "blacklistPatterns": [],
        "whitelistPatterns": []
      },
      "languageDetection": {
        "mode": "llm",
        "providerId": "google-default"
      },
      "uiLanguage": "auto"
    }
  },
  "prompt-token-migration-coverage": {
    "description": "Covers legacy prompt token migration for translate, custom actions, and video subtitles",
    "config": {
      "siteRules": {
        "userRules": [],
        "disabledBuiltInRules": []
      },
      "language": {
        "sourceCode": "eng",
        "targetCode": "cmn"
      },
      "providersConfig": [
        {
          "id": "google-default",
          "enabled": true,
          "name": "Gemini",
          "provider": "google",
          "reasoning": "none",
          "apiKey": "goog-key",
          "model": {
            "model": "gemini-2.5-pro",
            "isCustomModel": false,
            "customModel": ""
          }
        }
      ],
      "translate": {
        "providerId": "google-default",
        "mode": "translationOnly",
        "modeShortcut": "Alt+Shift+M",
        "enableAIContentAware": false,
        "node": {
          "enabled": true,
          "hotkey": "alt",
          "forceRetranslation": false
        },
        "page": {
          "range": "all",
          "autoTranslatePatterns": [],
          "neverAutoTranslatePatterns": [],
          "autoTranslateLanguages": [],
          "shortcut": "Alt+B",
          "preload": {
            "margin": 1000,
            "threshold": 0
          },
          "minCharactersPerNode": 0,
          "minWordsPerNode": 0,
          "enableTargetLanguageSkip": true,
          "skipLanguages": []
        },
        "customPromptsConfig": {
          "promptId": "legacy-translate-prompt",
          "patterns": [
            {
              "id": "legacy-translate-prompt",
              "name": "Legacy Translate Prompt",
              "systemPrompt": "Translate into {{targetLanguage}} with title {{webTitle}} and summary {{webSummary}}.",
              "prompt": "Title: {{webTitle}}\nSummary: {{webSummary}}\nTranslate to {{targetLanguage}}:\n{{input}}"
            }
          ]
        },
        "requestQueueConfig": {
          "capacity": 200,
          "rate": 2
        },
        "batchQueueConfig": {
          "maxCharactersPerBatch": 1000,
          "maxItemsPerBatch": 4
        },
        "translationNodeStyle": {
          "preset": "default",
          "isCustom": false,
          "customCSS": null,
          "color": "#176e69",
          "fontFamily": "inherit"
        },
        "readingControl": {
          "enabled": true
        }
      },
      "selectionToolbar": {
        "enabled": true,
        "disabledSelectionToolbarPatterns": [],
        "opacity": 100,
        "features": {
          "translate": {
            "enabled": true,
            "providerId": "google-default",
            "shortcut": "Alt+T"
          }
        }
      },
      "contextMenu": {
        "enabled": true
      },
      "inputTranslation": {
        "enabled": true,
        "providerId": "google-default",
        "fromLang": "sourceCode",
        "toLang": "targetCode",
        "enableCycle": false,
        "timeThreshold": 500
      },
      "siteControl": {
        "mode": "blacklist",
        "blacklistPatterns": [],
        "whitelistPatterns": []
      },
      "languageDetection": {
        "mode": "basic",
        "providerId": "google-default"
      },
      "uiLanguage": "auto"
    }
  },
  "default-dictionary-wording": {
    "description": "Renames dictionary wording from context to paragraphs",
    "config": {
      "siteRules": {
        "userRules": [],
        "disabledBuiltInRules": []
      },
      "language": {
        "sourceCode": "eng",
        "targetCode": "cmn"
      },
      "providersConfig": [
        {
          "id": "google-default",
          "enabled": true,
          "name": "Gemini",
          "provider": "google",
          "reasoning": "none",
          "apiKey": "goog-key",
          "model": {
            "model": "gemini-2.5-pro",
            "isCustomModel": false,
            "customModel": ""
          }
        }
      ],
      "translate": {
        "providerId": "google-default",
        "mode": "translationOnly",
        "modeShortcut": "Alt+Shift+M",
        "enableAIContentAware": false,
        "node": {
          "enabled": true,
          "hotkey": "alt",
          "forceRetranslation": false
        },
        "page": {
          "range": "all",
          "autoTranslatePatterns": [],
          "neverAutoTranslatePatterns": [],
          "autoTranslateLanguages": [],
          "shortcut": "Alt+B",
          "preload": {
            "margin": 1000,
            "threshold": 0
          },
          "minCharactersPerNode": 0,
          "minWordsPerNode": 0,
          "enableTargetLanguageSkip": true,
          "skipLanguages": []
        },
        "customPromptsConfig": {
          "promptId": null,
          "patterns": []
        },
        "requestQueueConfig": {
          "capacity": 200,
          "rate": 2
        },
        "batchQueueConfig": {
          "maxCharactersPerBatch": 1000,
          "maxItemsPerBatch": 4
        },
        "translationNodeStyle": {
          "preset": "default",
          "isCustom": false,
          "customCSS": null,
          "color": "#176e69",
          "fontFamily": "inherit"
        },
        "readingControl": {
          "enabled": true
        }
      },
      "selectionToolbar": {
        "enabled": true,
        "disabledSelectionToolbarPatterns": [],
        "opacity": 100,
        "features": {
          "translate": {
            "enabled": true,
            "providerId": "google-default",
            "shortcut": "Alt+T"
          }
        }
      },
      "contextMenu": {
        "enabled": true
      },
      "inputTranslation": {
        "enabled": true,
        "providerId": "google-default",
        "fromLang": "sourceCode",
        "toLang": "targetCode",
        "enableCycle": false,
        "timeThreshold": 500
      },
      "siteControl": {
        "mode": "blacklist",
        "blacklistPatterns": [],
        "whitelistPatterns": []
      },
      "languageDetection": {
        "mode": "basic",
        "providerId": "google-default"
      },
      "uiLanguage": "auto"
    }
  }
}
