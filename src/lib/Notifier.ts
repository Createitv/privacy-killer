import type { CleanResult } from "./CleanEngine"

export interface NotificationData {
  domain: string
  cleanResult: CleanResult
  timestamp: number
}

export class Notifier {
  private readonly NOTIFICATION_ID_PREFIX = "privacy-killer-"
  private notificationQueue: NotificationData[] = []
  private isProcessingQueue = false

  async showCleanNotification(domain: string, cleanResult: CleanResult): Promise<void> {
    const notificationData: NotificationData = {
      domain,
      cleanResult,
      timestamp: Date.now()
    }

    // 添加到队列
    this.notificationQueue.push(notificationData)
    
    // 处理队列
    if (!this.isProcessingQueue) {
      this.processNotificationQueue()
    }

    // 更新徽章
    await this.updateBadge(cleanResult)
  }

  private async processNotificationQueue(): Promise<void> {
    this.isProcessingQueue = true

    while (this.notificationQueue.length > 0) {
      const notification = this.notificationQueue.shift()!
      await this.createNotification(notification)
      
      // 避免通知过于频繁
      await this.delay(500)
    }

    this.isProcessingQueue = false
  }

  private async createNotification(data: NotificationData): Promise<void> {
    const { domain, cleanResult } = data
    const notificationId = `${this.NOTIFICATION_ID_PREFIX}${Date.now()}`

    const cleanedItems = []
    if (cleanResult.cookies > 0) cleanedItems.push(`${cleanResult.cookies} cookies`)
    if (cleanResult.localStorage > 0) cleanedItems.push("localStorage")
    if (cleanResult.indexedDB > 0) cleanedItems.push("indexedDB")
    if (cleanResult.cache > 0) cleanedItems.push("cache")
    if (cleanResult.serviceWorker > 0) cleanedItems.push("service workers")

    const title = cleanResult.success 
      ? `🗑️ ${domain} 已清理`
      : `⚠️ ${domain} 清理失败`

    const message = cleanResult.success
      ? `已清理: ${cleanedItems.join(", ") || "无数据"}`
      : `错误: ${cleanResult.errors.slice(0, 2).join(", ")}`

    try {
      await chrome.notifications.create(notificationId, {
        type: "basic",
        iconUrl: chrome.runtime.getURL("assets/icon.png"),
        title,
        message,
        priority: 1,
        requireInteraction: false
      })

      // 自动清除通知
      setTimeout(() => {
        chrome.notifications.clear(notificationId)
      }, 3000)

      // 点击通知处理
      this.setupNotificationClickHandler(notificationId, data)

    } catch (error) {
      console.error("Failed to create notification:", error)
    }
  }

  private setupNotificationClickHandler(notificationId: string, data: NotificationData): void {
    const handleClick = (clickedId: string) => {
      if (clickedId === notificationId) {
        // 打开详细信息（可以是 options 页面的日志部分）
        chrome.tabs.create({
          url: chrome.runtime.getURL(`options.html#logs?domain=${encodeURIComponent(data.domain)}`)
        })
        
        chrome.notifications.clear(notificationId)
        chrome.notifications.onClicked.removeListener(handleClick)
      }
    }

    chrome.notifications.onClicked.addListener(handleClick)
  }

  async updateBadge(cleanResult: CleanResult): Promise<void> {
    try {
      if (cleanResult.success) {
        // 显示绿色勾号，表示清理成功
        await chrome.action.setBadgeText({ text: "✓" })
        await chrome.action.setBadgeBackgroundColor({ color: "#4CAF50" })
        
        // 1.5秒后清除
        setTimeout(async () => {
          await chrome.action.setBadgeText({ text: "" })
        }, 1500)
      } else {
        // 显示红色感叹号，表示清理失败
        await chrome.action.setBadgeText({ text: "!" })
        await chrome.action.setBadgeBackgroundColor({ color: "#F44336" })
        
        // 3秒后清除
        setTimeout(async () => {
          await chrome.action.setBadgeText({ text: "" })
        }, 3000)
      }
    } catch (error) {
      console.error("Failed to update badge:", error)
    }
  }

  async showLoadingBadge(): Promise<void> {
    try {
      await chrome.action.setBadgeText({ text: "..." })
      await chrome.action.setBadgeBackgroundColor({ color: "#2196F3" })
    } catch (error) {
      console.error("Failed to show loading badge:", error)
    }
  }

  async clearBadge(): Promise<void> {
    try {
      await chrome.action.setBadgeText({ text: "" })
    } catch (error) {
      console.error("Failed to clear badge:", error)
    }
  }

  async showBatchCleanSummary(results: CleanResult[]): Promise<void> {
    const successCount = results.filter(r => r.success).length
    const totalCount = results.length
    const totalItems = results.reduce((sum, r) => sum + r.totalSize, 0)

    const title = `🧹 批量清理完成`
    const message = `成功: ${successCount}/${totalCount} 个域名，共清理 ${totalItems} 项数据`

    try {
      const notificationId = `${this.NOTIFICATION_ID_PREFIX}batch-${Date.now()}`
      
      await chrome.notifications.create(notificationId, {
        type: "basic",
        iconUrl: chrome.runtime.getURL("assets/icon.png"),
        title,
        message,
        priority: 2,
        requireInteraction: true
      })

      // 点击打开统计页面
      const handleClick = (clickedId: string) => {
        if (clickedId === notificationId) {
          chrome.tabs.create({
            url: chrome.runtime.getURL("options.html#logs")
          })
          chrome.notifications.clear(notificationId)
          chrome.notifications.onClicked.removeListener(handleClick)
        }
      }

      chrome.notifications.onClicked.addListener(handleClick)

    } catch (error) {
      console.error("Failed to show batch clean summary:", error)
    }
  }

  async showQuotaWarning(domain: string, size: number, limit: number): Promise<void> {
    const title = `⚠️ 数据量警告`
    const message = `${domain} 数据量 ${(size / 1024 / 1024).toFixed(1)}MB 超过限制 ${(limit / 1024 / 1024).toFixed(1)}MB`

    try {
      const notificationId = `${this.NOTIFICATION_ID_PREFIX}warning-${Date.now()}`
      
      await chrome.notifications.create(notificationId, {
        type: "basic",
        iconUrl: chrome.runtime.getURL("assets/icon.png"),
        title,
        message,
        priority: 1,
        requireInteraction: true
      })

      // 点击处理
      const handleClick = (clickedId: string) => {
        if (clickedId === notificationId) {
          chrome.tabs.create({
            url: chrome.runtime.getURL(`options.html#whitelist?add=${encodeURIComponent(domain)}`)
          })
          chrome.notifications.clear(notificationId)
          chrome.notifications.onClicked.removeListener(handleClick)
        }
      }

      chrome.notifications.onClicked.addListener(handleClick)

    } catch (error) {
      console.error("Failed to show quota warning:", error)
    }
  }

  async requestPermissions(): Promise<boolean> {
    try {
      return new Promise((resolve) => {
        chrome.notifications.getPermissionLevel((level) => {
          resolve(level === "granted")
        })
      })
    } catch {
      return false
    }
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms))
  }

  // 清理所有相关通知
  async clearAllNotifications(): Promise<void> {
    try {
      return new Promise((resolve) => {
        chrome.notifications.getAll((notifications) => {
          for (const id of Object.keys(notifications)) {
            if (id.startsWith(this.NOTIFICATION_ID_PREFIX)) {
              chrome.notifications.clear(id)
            }
          }
          resolve()
        })
      })
    } catch (error) {
      console.error("Failed to clear notifications:", error)
    }
  }
}