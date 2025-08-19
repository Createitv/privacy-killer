import type { CleanResult } from "./CleanEngine"
import { getMessage } from "./i18n"

export interface CleanLog {
  id: string
  domain: string
  timestamp: number
  cleanResult: CleanResult
  trigger: "tab_close" | "manual" | "popup" | "scheduled" | "burn_mode"
}

export interface LogFilter {
  startDate?: number
  endDate?: number
  domain?: string
  trigger?: string
  success?: boolean
}

export class LogRepo {
  private readonly DB_NAME = "PrivacyKillerLogs"
  private readonly DB_VERSION = 1
  private readonly STORE_NAME = "logs"
  private readonly MAX_LOGS = 10000

  private db: IDBDatabase | null = null
  private memoryCache: CleanLog[] = []

  constructor() {
    this.initDB()
  }

  private async initDB(): Promise<void> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.DB_NAME, this.DB_VERSION)

      request.onerror = () => reject(request.error)
      request.onsuccess = () => {
        this.db = request.result
        this.loadRecentLogs()
        resolve()
      }

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result
        if (!db.objectStoreNames.contains(this.STORE_NAME)) {
          const store = db.createObjectStore(this.STORE_NAME, { keyPath: "id" })
          store.createIndex("domain", "domain", { unique: false })
          store.createIndex("timestamp", "timestamp", { unique: false })
          store.createIndex("trigger", "trigger", { unique: false })
        }
      }
    })
  }

  async addLog(logData: Omit<CleanLog, "id">): Promise<void> {
    const log: CleanLog = {
      id: this.generateId(),
      ...logData
    }

    // 添加到内存缓存
    this.memoryCache.unshift(log)
    if (this.memoryCache.length > 100) {
      this.memoryCache.pop()
    }

    // 保存到 IndexedDB
    try {
      await this.saveToIndexedDB(log)
      await this.cleanupOldLogs()
    } catch (error) {
      console.error("Failed to save log to IndexedDB:", error)
    }
  }

  private async saveToIndexedDB(log: CleanLog): Promise<void> {
    if (!this.db) {
      await this.initDB()
    }

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([this.STORE_NAME], "readwrite")
      const store = transaction.objectStore(this.STORE_NAME)
      const request = store.add(log)

      request.onsuccess = () => resolve()
      request.onerror = () => reject(request.error)
    })
  }

  async getLogs(limit = 50, filter?: LogFilter): Promise<CleanLog[]> {
    // 优先从内存缓存返回
    if (!filter && limit <= this.memoryCache.length) {
      return this.memoryCache.slice(0, limit)
    }

    try {
      return await this.getLogsFromIndexedDB(limit, filter)
    } catch (error) {
      console.error("Failed to get logs from IndexedDB:", error)
      return this.memoryCache.slice(0, limit)
    }
  }

  private async getLogsFromIndexedDB(
    limit: number,
    filter?: LogFilter
  ): Promise<CleanLog[]> {
    if (!this.db) {
      await this.initDB()
    }

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([this.STORE_NAME], "readonly")
      const store = transaction.objectStore(this.STORE_NAME)
      const index = store.index("timestamp")
      const request = index.openCursor(null, "prev")

      const logs: CleanLog[] = []
      let count = 0

      request.onsuccess = (event) => {
        const cursor = (event.target as IDBRequest).result

        if (cursor && count < limit) {
          const log = cursor.value as CleanLog

          if (this.matchesFilter(log, filter)) {
            logs.push(log)
            count++
          }

          cursor.continue()
        } else {
          resolve(logs)
        }
      }

      request.onerror = () => reject(request.error)
    })
  }

  private matchesFilter(log: CleanLog, filter?: LogFilter): boolean {
    if (!filter) return true

    if (filter.startDate && log.timestamp < filter.startDate) return false
    if (filter.endDate && log.timestamp > filter.endDate) return false
    if (filter.domain && !log.domain.includes(filter.domain)) return false
    if (filter.trigger && log.trigger !== filter.trigger) return false
    if (
      filter.success !== undefined &&
      log.cleanResult.success !== filter.success
    )
      return false

    return true
  }

  async getLogById(id: string): Promise<CleanLog | null> {
    // 先从内存缓存查找
    const cached = this.memoryCache.find((log) => log.id === id)
    if (cached) return cached

    // 从 IndexedDB 查找
    if (!this.db) {
      await this.initDB()
    }

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([this.STORE_NAME], "readonly")
      const store = transaction.objectStore(this.STORE_NAME)
      const request = store.get(id)

      request.onsuccess = () => resolve(request.result || null)
      request.onerror = () => reject(request.error)
    })
  }

  async deleteLog(id: string): Promise<void> {
    // 从内存缓存删除
    const index = this.memoryCache.findIndex((log) => log.id === id)
    if (index !== -1) {
      this.memoryCache.splice(index, 1)
    }

    // 从 IndexedDB 删除
    if (!this.db) {
      await this.initDB()
    }

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([this.STORE_NAME], "readwrite")
      const store = transaction.objectStore(this.STORE_NAME)
      const request = store.delete(id)

      request.onsuccess = () => resolve()
      request.onerror = () => reject(request.error)
    })
  }

  async clearAllLogs(): Promise<void> {
    this.memoryCache = []

    if (!this.db) {
      await this.initDB()
    }

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([this.STORE_NAME], "readwrite")
      const store = transaction.objectStore(this.STORE_NAME)
      const request = store.clear()

      request.onsuccess = () => resolve()
      request.onerror = () => reject(request.error)
    })
  }

  async exportLogs(format: "json" | "csv" = "json"): Promise<string> {
    const logs = await this.getAllLogs()

    if (format === "csv") {
      return this.exportToCSV(logs)
    }

    // JSON 格式包含更多元数据
    const exportData = {
      metadata: {
        exportedAt: new Date().toISOString(),
        version: "0.0.1",
        totalRecords: logs.length,
        extension: "Privacy Killer"
      },
      logs: logs.map((log) => ({
        ...log,
        timestampFormatted: new Date(log.timestamp).toLocaleString("zh-CN"),
        triggerName: this.getTriggerName(log.trigger)
      }))
    }

    return JSON.stringify(exportData, null, 2)
  }

  async getAllLogs(): Promise<CleanLog[]> {
    return this.getLogs(this.MAX_LOGS)
  }

  private exportToCSV(logs: CleanLog[]): string {
    const headers = [
      getMessage("id") || "日志ID",
      getMessage("domain") || "域名",
      getMessage("time") || "时间戳",
      getMessage("trigger") || "触发方式",
      "是否成功",
      "Cookies数量",
      "LocalStorage数量",
      "IndexedDB数量",
      "缓存数量",
      "ServiceWorker数量",
      "总计项目",
      "错误信息"
    ]

    const rows = logs.map((log) => [
      log.id,
      log.domain,
      new Date(log.timestamp).toLocaleString("zh-CN"),
      this.getTriggerName(log.trigger),
      log.cleanResult.success ? getMessage("success") : getMessage("failed"),
      log.cleanResult.cookies || 0,
      log.cleanResult.localStorage || 0,
      log.cleanResult.indexedDB || 0,
      log.cleanResult.cache || 0,
      log.cleanResult.serviceWorker || 0,
      log.cleanResult.totalSize || 0,
      log.cleanResult.errors.join("; ")
    ])

    return [headers, ...rows]
      .map((row) =>
        row.map((cell) => `"${cell.toString().replace(/"/g, '""')}"`).join(",")
      )
      .join("\n")
  }

  private getTriggerName(trigger: string): string {
    const triggerNames: Record<string, string> = {
      tab_close: getMessage("triggerTabClose"),
      manual: getMessage("triggerManual"),
      popup: getMessage("triggerPopup"),
      scheduled: getMessage("triggerScheduled"),
      burn_mode: getMessage("burnMode")
    }
    return triggerNames[trigger] || trigger
  }

  async getStats(days = 30): Promise<{
    totalCleans: number
    domainsAffected: number
    averageCleanSize: number
    cleansByTrigger: Record<string, number>
    cleansByDay: Array<{ date: string; count: number }>
  }> {
    const startDate = Date.now() - days * 24 * 60 * 60 * 1000
    const logs = await this.getLogs(this.MAX_LOGS, { startDate })

    const uniqueDomains = new Set(logs.map((log) => log.domain))
    const totalSize = logs.reduce(
      (sum, log) => sum + log.cleanResult.totalSize,
      0
    )

    const cleansByTrigger: Record<string, number> = {}
    logs.forEach((log) => {
      cleansByTrigger[log.trigger] = (cleansByTrigger[log.trigger] || 0) + 1
    })

    const cleansByDay: Array<{ date: string; count: number }> = []
    const dayGroups: Record<string, number> = {}

    logs.forEach((log) => {
      const date = new Date(log.timestamp).toDateString()
      dayGroups[date] = (dayGroups[date] || 0) + 1
    })

    Object.entries(dayGroups).forEach(([date, count]) => {
      cleansByDay.push({ date, count })
    })

    return {
      totalCleans: logs.length,
      domainsAffected: uniqueDomains.size,
      averageCleanSize: logs.length > 0 ? totalSize / logs.length : 0,
      cleansByTrigger,
      cleansByDay
    }
  }

  private async loadRecentLogs(): Promise<void> {
    try {
      const logs = await this.getLogsFromIndexedDB(100)
      this.memoryCache = logs
    } catch (error) {
      console.error("Failed to load recent logs:", error)
    }
  }

  private async cleanupOldLogs(): Promise<void> {
    try {
      if (!this.db) return

      const transaction = this.db.transaction([this.STORE_NAME], "readwrite")
      const store = transaction.objectStore(this.STORE_NAME)
      const countRequest = store.count()

      countRequest.onsuccess = () => {
        const count = countRequest.result
        if (count > this.MAX_LOGS) {
          const deleteCount = count - this.MAX_LOGS
          const index = store.index("timestamp")
          const cursorRequest = index.openCursor()
          let deleted = 0

          cursorRequest.onsuccess = (event) => {
            const cursor = (event.target as IDBRequest).result
            if (cursor && deleted < deleteCount) {
              cursor.delete()
              deleted++
              cursor.continue()
            }
          }
        }
      }
    } catch (error) {
      console.error("Failed to cleanup old logs:", error)
    }
  }

  private generateId(): string {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
  }
}
