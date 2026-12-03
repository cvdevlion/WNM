import { browser } from "#imports"
import { db } from "@/utils/db/dexie/db"
import { logger } from "@/utils/logger"

export const CHECK_INTERVAL_MINUTES = 24 * 60

export const TRANSLATION_CACHE_CLEANUP_ALARM = "cache-cleanup"
export const TRANSLATION_CACHE_MAX_AGE_MINUTES = 7 * 24 * 60
export const TRANSLATION_CACHE_MAX_COUNT = 5000

export const REQUEST_RECORD_CLEANUP_ALARM = "request-record-cleanup"
export const REQUEST_RECORD_MAX_COUNT = 10000
export const REQUEST_RECORD_MAX_AGE_DAYS = 120

export const SUMMARY_CACHE_CLEANUP_ALARM = "summary-cache-cleanup"
export const SUMMARY_CACHE_MAX_AGE_MINUTES = 7 * 24 * 60

async function ensureAlarmExists(name: string): Promise<void> {
  const existing = await browser.alarms.get(name)
  if (!existing) {
    await browser.alarms.create(name, {
      delayInMinutes: 1,
      periodInMinutes: CHECK_INTERVAL_MINUTES,
    })
  }
}

/**
 * Registers the MV3 alarm listener synchronously on the first turn of the
 * service worker so wake-triggering alarms are never dropped, then ensures the
 * periodic alarms exist asynchronously.
 */
export function setUpDatabaseCleanup(): Promise<void> {
  browser.alarms.onAlarm.addListener(async (alarm) => {
    if (alarm.name === TRANSLATION_CACHE_CLEANUP_ALARM) {
      await cleanupOldTranslationCache()
    } else if (alarm.name === REQUEST_RECORD_CLEANUP_ALARM) {
      await cleanupOldRequestRecords()
    } else if (alarm.name === SUMMARY_CACHE_CLEANUP_ALARM) {
      await cleanupOldSummaryCache()
    }
  })

  return Promise.all([
    ensureAlarmExists(TRANSLATION_CACHE_CLEANUP_ALARM),
    ensureAlarmExists(REQUEST_RECORD_CLEANUP_ALARM),
    ensureAlarmExists(SUMMARY_CACHE_CLEANUP_ALARM),
  ]).then(() => undefined)
}

async function cleanupOldTranslationCache() {
  try {
    const cutoffDate = new Date()
    cutoffDate.setTime(cutoffDate.getTime() - TRANSLATION_CACHE_MAX_AGE_MINUTES * 60 * 1000)

    const deletedCount = await db.translationCache.where("createdAt").below(cutoffDate).delete()
    if (deletedCount > 0) {
      logger.info(`Cache cleanup: Deleted ${deletedCount} old translation cache entries`)
    }

    if (typeof db.translationCache.count === "function") {
      const totalCount = await db.translationCache.count()
      if (totalCount > TRANSLATION_CACHE_MAX_COUNT) {
        const excessCount = totalCount - TRANSLATION_CACHE_MAX_COUNT
        const oldestEntries = await db.translationCache
          .orderBy("createdAt")
          .limit(excessCount)
          .primaryKeys()
        await db.translationCache.bulkDelete(oldestEntries)
        logger.info(
          `Cache cleanup: Trimmed ${excessCount} oldest translation cache entries (limit ${TRANSLATION_CACHE_MAX_COUNT})`,
        )
      }
    }
  } catch (error) {
    logger.error("Failed to cleanup old cache:", error)
  }
}

export async function cleanupAllTranslationCache() {
  try {
    await db.translationCache.clear()
    logger.info("Cache cleanup: Deleted all translation cache entries")
  } catch (error) {
    logger.error("Failed to cleanup all cache:", error)
    throw error
  }
}

async function cleanupOldRequestRecords() {
  try {
    const totalCount = await db.batchRequestRecord.count()

    if (totalCount > REQUEST_RECORD_MAX_COUNT) {
      const excessCount = totalCount - REQUEST_RECORD_MAX_COUNT
      const oldestRecords = await db.batchRequestRecord
        .orderBy("createdAt")
        .limit(excessCount)
        .toArray()

      const keysToDelete = oldestRecords.map((record) => record.key)
      await db.batchRequestRecord.bulkDelete(keysToDelete)

      logger.info(
        `Request records cleanup: Deleted ${excessCount} oldest records (count exceeded ${REQUEST_RECORD_MAX_COUNT})`,
      )
    }

    const cutoffDate = new Date()
    cutoffDate.setDate(cutoffDate.getDate() - REQUEST_RECORD_MAX_AGE_DAYS)

    const deletedByAgeCount = await db.batchRequestRecord
      .where("createdAt")
      .below(cutoffDate)
      .delete()

    if (deletedByAgeCount > 0) {
      logger.info(
        `Request records cleanup: Deleted ${deletedByAgeCount} records older than ${REQUEST_RECORD_MAX_AGE_DAYS} days`,
      )
    }
  } catch (error) {
    logger.error("Failed to cleanup old request records:", error)
  }
}

export async function cleanupAllRequestRecords() {
  try {
    await db.batchRequestRecord.clear()
    logger.info("Request records cleanup: Deleted all batch request records")
  } catch (error) {
    logger.error("Failed to cleanup all request records:", error)
    throw error
  }
}

async function cleanupOldSummaryCache() {
  try {
    const cutoffDate = new Date()
    cutoffDate.setTime(cutoffDate.getTime() - SUMMARY_CACHE_MAX_AGE_MINUTES * 60 * 1000)

    const deletedCount = await db.articleSummaryCache.where("createdAt").below(cutoffDate).delete()

    if (deletedCount > 0) {
      logger.info(
        `Summary cache cleanup: Deleted ${deletedCount} old article summary cache entries`,
      )
    }
  } catch (error) {
    logger.error("Failed to cleanup old summary cache:", error)
  }
}

export async function cleanupAllSummaryCache() {
  try {
    await db.articleSummaryCache.clear()
    logger.info("Summary cache cleanup: Deleted all article summary cache entries")
  } catch (error) {
    logger.error("Failed to cleanup all summary cache:", error)
    throw error
  }
}
