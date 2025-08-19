import { CleanEngine } from "~lib/CleanEngine"
import { LogRepo } from "~lib/LogRepo"
import { Notifier } from "~lib/Notifier"
import { getMessage } from "~lib/i18n"

class PrivacyKillerBackground {
  private cleanEngine: CleanEngine
  private logRepo: LogRepo
  private notifier: Notifier

  constructor() {
    this.cleanEngine = new CleanEngine()
    this.logRepo = new LogRepo()
    this.notifier = new Notifier()
    this.initializeEventListeners()
  }

  private initializeEventListeners() {
    // 存储标签页URL映射，用于关闭时获取URL
    const tabUrlMap = new Map<number, string>()

    // 监听标签页更新，记录URL
    chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
      if (tab.url && changeInfo.status === 'complete') {
        tabUrlMap.set(tabId, tab.url)
      }
    })

    // 监听新标签页创建
    chrome.tabs.onCreated.addListener((tab) => {
      if (tab.url && tab.id) {
        tabUrlMap.set(tab.id, tab.url)
      }
    })

    // 监听标签页关闭事件
    chrome.tabs.onRemoved.addListener(async (tabId, _removeInfo) => {
      try {
        const url = tabUrlMap.get(tabId)
        if (url) {
          await this.handleTabClosed(url)
          tabUrlMap.delete(tabId)
        }
      } catch (error) {
        console.error("Error handling tab close:", error)
      }
    })

    // 监听扩展图标点击
    chrome.action.onClicked.addListener(async (tab) => {
      if (tab.url) {
        await this.handleQuickClean(tab.url)
      }
    })

    // 监听消息
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      this.handleMessage(message, _sender, sendResponse)
      return true
    })

    // 监听定时器
    chrome.alarms.onAlarm.addListener((alarm) => {
      if (alarm.name === "privacy-killer-cleanup") {
        this.performScheduledCleanup()
      }
    })
  }

  private async handleTabClosed(url: string) {
    const domain = this.extractDomain(url)
    if (!domain) return

    const isWhitelisted = await this.isWhitelisted(domain)
    if (isWhitelisted) return

    // 检查是否启用即焚模式
    const burnModeEnabled = await this.isBurnModeEnabled(domain)
    if (burnModeEnabled) {
      // 即焚模式：显示确认对话框
      await this.showBurnModeConfirmation(domain)
    } else {
      // 普通模式：直接清理
      const settings = await this.getSettings()
      const cleanResult = await this.cleanEngine.cleanDomain(domain, settings)
      
      await this.logRepo.addLog({
        domain,
        timestamp: Date.now(),
        cleanResult,
        trigger: "tab_close"
      })

      await this.notifier.showCleanNotification(domain, cleanResult)
    }
  }

  private async handleQuickClean(url: string) {
    const domain = this.extractDomain(url)
    if (!domain) return

    const settings = await this.getSettings()
    const cleanResult = await this.cleanEngine.cleanDomain(domain, settings)
    
    await this.logRepo.addLog({
      domain,
      timestamp: Date.now(),
      cleanResult,
      trigger: "manual"
    })

    await this.notifier.showCleanNotification(domain, cleanResult)
  }

  private async handleMessage(message: any, _sender: any, sendResponse: any) {
    switch (message.type) {
      case "GET_DOMAIN_DATA":
        const domain = this.extractDomain(message.url)
        if (domain) {
          const data = await this.cleanEngine.getDomainData(domain)
          sendResponse({ success: true, data })
        }
        break

      case "CLEAN_DOMAIN":
        const targetDomain = this.extractDomain(message.url)
        if (targetDomain) {
          const settings = await this.getSettings()
          const result = await this.cleanEngine.cleanDomain(targetDomain, settings)
          await this.logRepo.addLog({
            domain: targetDomain,
            timestamp: Date.now(),
            cleanResult: result,
            trigger: "popup"
          })
          sendResponse({ success: true, result })
        }
        break

      case "ADD_TO_WHITELIST":
        await this.addToWhitelist(message.domain)
        sendResponse({ success: true })
        break

      case "GET_LOGS":
        const logs = await this.logRepo.getLogs(message.limit)
        sendResponse({ success: true, logs })
        break

      case "EXPORT_LOGS":
        try {
          const exportData = await this.logRepo.exportLogs(message.format)
          sendResponse({ success: true, data: exportData })
        } catch (error) {
          console.error("Export logs failed:", error)
          sendResponse({ success: false, error: getMessage("failed") })
        }
        break

      case "CLEAR_LOGS":
        try {
          await this.logRepo.clearAllLogs()
          sendResponse({ success: true })
        } catch (error) {
          console.error("Clear logs failed:", error)
          sendResponse({ success: false, error: getMessage("failed") })
        }
        break

      case "UPDATE_BURN_MODE":
        // 即焚模式状态已在前端更新，这里可以做额外处理
        sendResponse({ success: true })
        break

      default:
        sendResponse({ success: false, error: "Unknown message type" })
    }
  }

  private extractDomain(url: string): string | null {
    try {
      const urlObj = new URL(url)
      return urlObj.hostname
    } catch {
      return null
    }
  }

  private async isWhitelisted(domain: string): Promise<boolean> {
    const { whitelist = [] } = await chrome.storage.sync.get("whitelist")
    return whitelist.some((item: any) => 
      item.domain === domain || 
      (item.domain.startsWith("*.") && domain.endsWith(item.domain.slice(2)))
    )
  }

  private async addToWhitelist(domain: string) {
    const { whitelist = [] } = await chrome.storage.sync.get("whitelist")
    if (!whitelist.find((item: any) => item.domain === domain)) {
      whitelist.push({
        domain,
        scope: ["cookies", "localStorage", "indexedDB"],
        note: "",
        enabled: true,
        addedAt: Date.now()
      })
      await chrome.storage.sync.set({ whitelist })
    }
  }

  private async isBurnModeEnabled(domain: string): Promise<boolean> {
    const { burnModeDomains = {} } = await chrome.storage.local.get("burnModeDomains")
    return burnModeDomains[domain] || false
  }

  private async showBurnModeConfirmation(domain: string) {
    try {
      // 创建确认对话框的通知
      const notificationId = `burn-mode-${domain}-${Date.now()}`
      await chrome.notifications.create(notificationId, {
        type: "basic",
        iconUrl: "assets/icon.png",
        title: getMessage("burnMode") + "确认",
        message: getMessage("confirmClearBurnData").replace("{domain}", domain),
        buttons: [
          { title: getMessage("clean") },
          { title: getMessage("cancel") }
        ],
        requireInteraction: true
      })

      // 监听通知点击事件
      const handleNotificationClick = async (clickedNotificationId: string, buttonIndex?: number) => {
        if (clickedNotificationId === notificationId) {
          chrome.notifications.clear(notificationId)
          
          if (buttonIndex === 0) { // 确认清除
            const settings = await this.getSettings()
            const cleanResult = await this.cleanEngine.cleanDomain(domain, settings)
            
            await this.logRepo.addLog({
              domain,
              timestamp: Date.now(),
              cleanResult,
              trigger: "burn_mode"
            })

            await this.notifier.showCleanNotification(domain, cleanResult)
          }
          
          // 移除事件监听器
          chrome.notifications.onButtonClicked.removeListener(handleNotificationClick)
          chrome.notifications.onClicked.removeListener(handleNotificationClick)
        }
      }

      // 添加事件监听器
      chrome.notifications.onButtonClicked.addListener(handleNotificationClick)
      chrome.notifications.onClicked.addListener(handleNotificationClick)

      // 10秒后自动清除通知
      setTimeout(() => {
        chrome.notifications.clear(notificationId)
        chrome.notifications.onButtonClicked.removeListener(handleNotificationClick)
        chrome.notifications.onClicked.removeListener(handleNotificationClick)
      }, 10000)

    } catch (error) {
      console.error("Failed to show burn mode confirmation:", error)
    }
  }

  private async getSettings() {
    const defaults = {
      autoClean: true,
      deepClean: false,
      cleanCache: false,
      cleanServiceWorker: false,
      cleanHSTS: false,
      minInterval: 0,
      confirmBeforeClean: false
    }
    const { settings = defaults } = await chrome.storage.sync.get("settings")
    return { ...defaults, ...settings }
  }

  private async performScheduledCleanup() {
    // 定期清理逻辑（可选功能）
  }
}

// 初始化后台服务
new PrivacyKillerBackground()