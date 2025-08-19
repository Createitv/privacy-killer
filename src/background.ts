import { CleanEngine } from "~lib/CleanEngine"
import { LogRepo } from "~lib/LogRepo"
import { Notifier } from "~lib/Notifier"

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
    // 监听标签页关闭事件
    chrome.tabs.onRemoved.addListener(async (tabId, removeInfo) => {
      try {
        const tab = await this.getTabInfo(tabId)
        if (tab?.url) {
          await this.handleTabClosed(tab.url)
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
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      this.handleMessage(message, sender, sendResponse)
      return true
    })

    // 监听定时器
    chrome.alarms.onAlarm.addListener((alarm) => {
      if (alarm.name === "privacy-killer-cleanup") {
        this.performScheduledCleanup()
      }
    })
  }

  private async getTabInfo(tabId: number) {
    try {
      return await chrome.tabs.get(tabId)
    } catch {
      return null
    }
  }

  private async handleTabClosed(url: string) {
    const domain = this.extractDomain(url)
    if (!domain) return

    const isWhitelisted = await this.isWhitelisted(domain)
    if (isWhitelisted) return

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

  private async handleMessage(message: any, sender: any, sendResponse: any) {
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