// i18n 工具函数
export function getMessage(
  key: string,
  substitutions?: string[] | Record<string, string>
): string {
  // 首先尝试使用 Chrome Extension i18n API
  if (typeof chrome !== "undefined" && chrome.i18n && chrome.i18n.getMessage) {
    try {
      const message = chrome.i18n.getMessage(key, substitutions as any)
      if (message && message !== key) {
        return message
      }
    } catch (error) {
      console.warn(`Failed to get i18n message for key: ${key}`, error)
    }
  }

  // 降级处理：返回英文翻译
  const messages: Record<string, string> = {
    unknownDomain: "Unknown Domain",
    items: "items",
    lastClean: "Last clean",
    justNow: "just now",
    minutesAgo: "minutes ago",
    hoursAgo: "hours ago",
    daysAgo: "days ago",
    clean: "Clean",
    burnMode: "Burn Mode",
    burnModeEnabled: "Burn Mode Enabled",
    burnModeDesc: "Will prompt to clear all data when closing this tab",
    whitelist: "Whitelist",
    protected: "Protected",
    cleaningMode: "Cleaning Mode",
    recentCleans: "Recent Cleans",
    viewAll: "View All",
    noCleanRecords: "No clean records",
    exportLogs: "Export Logs",
    feedback: "Feedback",
    addToWhitelist: "Add Whitelist",
    modeStandard: "Standard",
    modeDeep: "Deep",
    modeCustom: "Custom",
    modeStandardDesc: "Clean cookies and storage only",
    modeDeepDesc: "Additional cache and service worker cleanup",
    modeCustomDesc: "Configure detailed rules in options",
    autoClean: "Auto Clean",
    autoCleanDesc: "Automatically clean domain data when closing tabs",
    deepClean: "Deep Clean",
    deepCleanDesc: "Additionally clean cache and service workers",
    cleanCache: "Clean Cache",
    cleanCacheDesc: "Clean browser cache data",
    cleanServiceWorker: "Clean Service Workers",
    cleanServiceWorkerDesc: "Clean registered service workers",
    confirmBeforeClean: "Confirm Before Clean",
    confirmBeforeCleanDesc: "Show confirmation dialog before cleaning",
    minCleanInterval: "Minimum Clean Interval (minutes)",
    intervalZeroDesc: "Set to 0 for immediate cleaning",
    dataSizeWarning: "Data Size Warning Threshold (MB)",
    dataSizeWarningDesc: "Show warning when data exceeds this size",
    addWhitelist: "Add to Whitelist",
    domainPlaceholder: "Enter domain like example.com or *.example.com",
    add: "Add",
    wildcardSupport:
      "Supports wildcards like *.example.com to match all subdomains",
    whitelistItems: "Whitelist Items",
    domain: "Domain",
    protectionScope: "Protection Scope",
    status: "Status",
    actions: "Actions",
    enable: "Enable",
    delete: "Delete",
    noWhitelistItems: "No whitelist items",
    logFilter: "Log Filter",
    exportJSON: "Export JSON",
    exportCSV: "Export CSV",
    clearLogs: "Clear Logs",
    filterDomain: "Filter by domain...",
    cleanLogs: "Clean Logs",
    totalRecords: "Total {count} records",
    time: "Time",
    trigger: "Trigger",
    cleanResult: "Clean Result",
    triggerTabClose: "Tab Close",
    triggerManual: "Manual",
    triggerPopup: "Popup",
    triggerScheduled: "Scheduled",
    success: "Success",
    failed: "Failed",
    noLogRecords: "No log records",
    labFeaturesTitle: "Lab Features",
    labWarning: "Experimental Features Warning",
    labWarningDesc:
      "The following features are under development and may be unstable or have security risks. Use with caution.",
    cleanHSTS: "Clean HSTS Data",
    cleanHSTSDesc:
      "Clean HTTP Strict Transport Security settings (experimental)",
    about: "About",
    version: "Version",
    githubRepo: "GitHub Repository",
    reportIssue: "Report Issue",
    resetAllSettings: "Reset All Settings",
    confirmResetSettings:
      "Are you sure you want to reset all settings? This action cannot be undone.",
    confirmClearLogs:
      "Are you sure you want to clear all logs? This action cannot be undone.",
    confirmClearBurnData: "Clear all data for {domain}?",
    cancel: "Cancel",
    cleanRules: "Clean Rules",
    logsAudit: "Logs & Audit",
    labFeatures: "Lab Features",
    advancedSettings: "Advanced Settings",
    whitelistDesc: "Manage protected domains",
    whitelistHelp:
      "Add trusted websites to the whitelist. Data from these sites will not be automatically cleaned."
  }

  let message = messages[key] || key

  // 简单的参数替换
  if (substitutions) {
    if (Array.isArray(substitutions)) {
      substitutions.forEach((sub, index) => {
        message = message.replace(`$${index + 1}`, sub)
      })
    } else {
      Object.entries(substitutions).forEach(([placeholder, value]) => {
        message = message.replace(`{${placeholder}}`, value)
      })
    }
  }

  return message
}

// 格式化时间的国际化函数
export function formatTimeAgo(timestamp: number): string {
  const now = Date.now()
  const diff = now - timestamp
  const minutes = Math.floor(diff / 60000)
  const hours = Math.floor(diff / 3600000)
  const days = Math.floor(diff / 86400000)

  if (days > 0) return `${days} ${getMessage("daysAgo")}`
  if (hours > 0) return `${hours} ${getMessage("hoursAgo")}`
  if (minutes > 0) return `${minutes} ${getMessage("minutesAgo")}`
  return getMessage("justNow")
}
