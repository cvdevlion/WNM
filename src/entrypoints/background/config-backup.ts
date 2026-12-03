import type { Config } from "@/types/config/config"
import { browser, storage } from "#imports"
import { addBackup, isSameAsLatestBackup } from "@/utils/backup/storage"
import { EXTENSION_VERSION } from "@/utils/constants/app"
import { BACKUP_INTERVAL_MINUTES } from "@/utils/constants/backup"
import { CONFIG_SCHEMA_VERSION, CONFIG_STORAGE_KEY } from "@/utils/constants/config"
import { logger } from "@/utils/logger"

const CONFIG_BACKUP_ALARM = "config-backup"

/**
 * Registers the MV3 alarm listener synchronously on SW startup so wake alarms
 * are never dropped, and creates the periodic alarm only if it does not already
 * exist (preventing every SW wake from resetting the countdown to 1 minute).
 */
export function setUpConfigBackup(): void {
  browser.alarms.onAlarm.addListener(async (alarm) => {
    if (alarm.name === CONFIG_BACKUP_ALARM) {
      await performAutoBackup()
    }
  })

  void (async () => {
    const existing = await browser.alarms.get(CONFIG_BACKUP_ALARM)
    if (!existing) {
      await browser.alarms.create(CONFIG_BACKUP_ALARM, {
        delayInMinutes: 1,
        periodInMinutes: BACKUP_INTERVAL_MINUTES,
      })
      logger.info("Config auto-backup scheduled every", BACKUP_INTERVAL_MINUTES, "minutes")
    }
  })()
}

async function performAutoBackup() {
  try {
    const config = await storage.getItem<Config>(`local:${CONFIG_STORAGE_KEY}`)

    if (!config) {
      logger.warn("No config found to backup")
      return
    }

    if (await isSameAsLatestBackup(config, CONFIG_SCHEMA_VERSION)) {
      logger.info("Skipping backup: config is identical to latest backup")
      return
    }

    await addBackup(config, EXTENSION_VERSION)
    logger.info("Auto backup completed successfully")
  } catch (error) {
    logger.error("Failed to perform auto backup:", error)
  }
}
