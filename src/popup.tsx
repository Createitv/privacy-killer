import { useEffect, useState } from "react"
import type { DomainData } from "~lib/CleanEngine"
import { getMessage, formatTimeAgo } from "~lib/i18n"

import "~style.css"

interface ScenarioMode {
  id: "standard" | "deep" | "custom"
  name: string
  description: string
}

interface RecentLog {
  id: string
  domain: string
  timestamp: number
  totalItems: number
}

const SCENARIO_MODES: ScenarioMode[] = [
  { id: "standard", name: getMessage("modeStandard"), description: getMessage("modeStandardDesc") },
  { id: "deep", name: getMessage("modeDeep"), description: getMessage("modeDeepDesc") },
  { id: "custom", name: getMessage("modeCustom"), description: getMessage("modeCustomDesc") }
]

function IndexPopup() {
  const [currentDomain, setCurrentDomain] = useState<string>("")
  const [domainData, setDomainData] = useState<DomainData | null>(null)
  const [isWhitelisted, setIsWhitelisted] = useState(false)
  const [selectedMode, setSelectedMode] = useState<"standard" | "deep" | "custom">("standard")
  const [isLoading, setIsLoading] = useState(false)
  const [recentLogs, setRecentLogs] = useState<RecentLog[]>([])
  const [lastCleanTime, setLastCleanTime] = useState<number | null>(null)
  const [isBurnModeEnabled, setIsBurnModeEnabled] = useState(false)

  useEffect(() => {
    initializePopup()
  }, [])

  const initializePopup = async () => {
    try {
      // 获取当前标签页信息
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
      if (tab.url) {
        const domain = extractDomain(tab.url)
        setCurrentDomain(domain)

        // 获取域名数据
        const response = await chrome.runtime.sendMessage({
          type: "GET_DOMAIN_DATA",
          url: tab.url
        })
        if (response.success) {
          setDomainData(response.data)
        }

        // 检查白名单状态
        await checkWhitelistStatus(domain)

        // 检查即焚模式状态
        await checkBurnModeStatus(domain)
      }

      // 获取最近日志
      await loadRecentLogs()

      // 获取设置
      await loadSettings()

    } catch (error) {
      console.error("Failed to initialize popup:", error)
    }
  }

  const extractDomain = (url: string): string => {
    try {
      return new URL(url).hostname
    } catch {
      return ""
    }
  }

  const checkWhitelistStatus = async (domain: string) => {
    try {
      const { whitelist = [] } = await chrome.storage.sync.get("whitelist")
      const isListed = whitelist.some((item: any) =>
        item.domain === domain ||
        (item.domain.startsWith("*.") && domain.endsWith(item.domain.slice(2)))
      )
      setIsWhitelisted(isListed)
    } catch (error) {
      console.error("Failed to check whitelist:", error)
    }
  }

  const checkBurnModeStatus = async (domain: string) => {
    try {
      const { burnModeDomains = {} } = await chrome.storage.local.get("burnModeDomains")
      setIsBurnModeEnabled(burnModeDomains[domain] || false)
    } catch (error) {
      console.error("Failed to check burn mode status:", error)
    }
  }

  const toggleBurnMode = async () => {
    if (!currentDomain) return

    try {
      const { burnModeDomains = {} } = await chrome.storage.local.get("burnModeDomains")
      const newStatus = !isBurnModeEnabled

      burnModeDomains[currentDomain] = newStatus
      await chrome.storage.local.set({ burnModeDomains })

      // 通知后台脚本更新即焚模式状态
      await chrome.runtime.sendMessage({
        type: "UPDATE_BURN_MODE",
        domain: currentDomain,
        enabled: newStatus
      })

      setIsBurnModeEnabled(newStatus)
    } catch (error) {
      console.error("Failed to toggle burn mode:", error)
    }
  }

  const loadRecentLogs = async () => {
    try {
      const response = await chrome.runtime.sendMessage({
        type: "GET_LOGS",
        limit: 3
      })
      if (response.success) {
        const logs = response.logs.map((log: any) => ({
          id: log.id,
          domain: log.domain,
          timestamp: log.timestamp,
          totalItems: log.cleanResult.totalSize
        }))
        setRecentLogs(logs)

        // 设置最后清理时间
        if (logs.length > 0) {
          setLastCleanTime(logs[0].timestamp)
        }
      }
    } catch (error) {
      console.error("Failed to load recent logs:", error)
    }
  }

  const loadSettings = async () => {
    try {
      const { settings = {} } = await chrome.storage.sync.get("settings")
      if (settings.deepClean) {
        setSelectedMode("deep")
      } else if (settings.customMode) {
        setSelectedMode("custom")
      }
    } catch (error) {
      console.error("Failed to load settings:", error)
    }
  }

  const handleCleanNow = async () => {
    if (!currentDomain || isLoading) return

    setIsLoading(true)

    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
      if (!tab.url) return

      const response = await chrome.runtime.sendMessage({
        type: "CLEAN_DOMAIN",
        url: tab.url,
        mode: selectedMode
      })

      if (response.success) {
        // 刷新数据
        await initializePopup()
      }
    } catch (error) {
      console.error("Failed to clean domain:", error)
    } finally {
      setIsLoading(false)
    }
  }

  const handleAddToWhitelist = async () => {
    if (!currentDomain || isLoading) return

    try {
      await chrome.runtime.sendMessage({
        type: "ADD_TO_WHITELIST",
        domain: currentDomain
      })

      setIsWhitelisted(true)

      // 1秒后关闭 popup
      setTimeout(() => {
        window.close()
      }, 1000)
    } catch (error) {
      console.error("Failed to add to whitelist:", error)
    }
  }

  const openOptionsPage = () => {
    chrome.runtime.openOptionsPage()
    window.close()
  }

  const openLogsPage = (domain?: string) => {
    const url = domain
      ? `options.html#logs?domain=${encodeURIComponent(domain)}`
      : "options.html#logs"
    chrome.tabs.create({ url: chrome.runtime.getURL(url) })
    window.close()
  }

  const calculateDataPercentage = () => {
    if (!domainData) return { cookies: 0, storage: 0, cache: 0 }

    const total = domainData.cookies + domainData.localStorage + domainData.indexedDB + domainData.cache
    if (total === 0) return { cookies: 0, storage: 0, cache: 0 }

    return {
      cookies: (domainData.cookies / total) * 100,
      storage: ((domainData.localStorage + domainData.indexedDB) / total) * 100,
      cache: (domainData.cache / total) * 100
    }
  }

  const percentages = calculateDataPercentage()

  return (
    <div className="w-[350px] h-[500px] bg-white text-gray-900 flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-gray-200">
        <div className="flex items-center space-x-2">
          <div className="w-6 h-6 bg-black rounded-full flex items-center justify-center">
            <span className="text-white text-xs font-bold">P</span>
          </div>
          <div>
            <div className="font-medium text-sm">Privacy Killer</div>
            <div className="text-xs text-gray-600 truncate max-w-[200px]">
              {currentDomain || getMessage("unknownDomain")}
            </div>
          </div>
        </div>
        <button
          onClick={openOptionsPage}
          className="p-1 hover:bg-gray-100 rounded transition-colors"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
        </button>
      </div>

      {/* KPI Card */}
      <div className="p-4">
        <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
          <div className="flex items-center justify-center mb-3">
            <div className="relative w-24 h-24">
              <svg className="w-24 h-24 transform -rotate-90">
                <circle
                  cx="48"
                  cy="48"
                  r="40"
                  stroke="currentColor"
                  strokeWidth="8"
                  fill="none"
                  className="text-gray-300"
                />
                <circle
                  cx="48"
                  cy="48"
                  r="40"
                  stroke="#000000"
                  strokeWidth="8"
                  fill="none"
                  strokeDasharray={`${percentages.cookies * 2.51} 251.2`}
                  className="transition-all duration-300"
                />
                <circle
                  cx="48"
                  cy="48"
                  r="40"
                  stroke="#4B5563"
                  strokeWidth="8"
                  fill="none"
                  strokeDasharray={`${percentages.storage * 2.51} 251.2`}
                  strokeDashoffset={`-${percentages.cookies * 2.51}`}
                  className="transition-all duration-300"
                />
                <circle
                  cx="48"
                  cy="48"
                  r="40"
                  stroke="#9CA3AF"
                  strokeWidth="8"
                  fill="none"
                  strokeDasharray={`${percentages.cache * 2.51} 251.2`}
                  strokeDashoffset={`-${(percentages.cookies + percentages.storage) * 2.51}`}
                  className="transition-all duration-300"
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="text-center">
                  <div className="text-lg font-bold">
                    {domainData ? domainData.cookies + domainData.localStorage + domainData.indexedDB + domainData.cache : 0}
                  </div>
                  <div className="text-xs text-gray-600">{getMessage("items")}</div>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="text-center">
              <div className="w-3 h-3 bg-black rounded-full mx-auto mb-1"></div>
              <div className="font-medium">{domainData?.cookies || 0}</div>
              <div className="text-gray-600">Cookies</div>
            </div>
            <div className="text-center">
              <div className="w-3 h-3 bg-gray-600 rounded-full mx-auto mb-1"></div>
              <div className="font-medium">{(domainData?.localStorage || 0) + (domainData?.indexedDB || 0)}</div>
              <div className="text-gray-600">Storage</div>
            </div>
            <div className="text-center">
              <div className="w-3 h-3 bg-gray-400 rounded-full mx-auto mb-1"></div>
              <div className="font-medium">{domainData?.cache || 0}</div>
              <div className="text-gray-600">Cache</div>
            </div>
          </div>

          {lastCleanTime && (
            <div className="text-center text-xs text-gray-600 mt-2">
              {getMessage("lastClean")}: {formatTimeAgo(lastCleanTime)}
            </div>
          )}
        </div>
      </div>

      {/* Quick Actions */}
      <div className="px-4 pb-4">
        <div className="grid grid-cols-3 gap-2">
          <button
            onClick={handleCleanNow}
            disabled={isLoading || !currentDomain}
            className="flex items-center justify-center space-x-1 bg-black hover:bg-gray-800 disabled:bg-gray-400 text-white px-3 py-2 rounded-lg font-medium transition-colors"
          >
            {isLoading ? (
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
            ) : (
              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            )}
            <span className="text-xs">{getMessage("clean")}</span>
          </button>

          <button
            onClick={toggleBurnMode}
            disabled={!currentDomain}
            className={`flex items-center justify-center space-x-1 px-3 py-2 rounded-lg font-medium transition-colors ${isBurnModeEnabled
              ? "bg-red-600 hover:bg-red-700 text-white"
              : "bg-gray-200 hover:bg-gray-300 text-gray-900"
              }`}
          >
            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 18.657A8 8 0 016.343 7.343S7 9 9 10c0-2 .5-5 2.986-7C14 5 16.09 5.777 17.656 7.343A7.975 7.975 0 0120 13a7.975 7.975 0 01-2.343 5.657z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.879 16.121A3 3 0 1012.015 11L11 14H9c0 .768.293 1.536.879 2.121z" />
            </svg>
            <span className="text-xs">{getMessage("burnMode")}</span>
          </button>

          <button
            onClick={handleAddToWhitelist}
            disabled={isWhitelisted || !currentDomain}
            className={`flex items-center justify-center space-x-1 px-3 py-2 rounded-lg font-medium transition-colors ${isWhitelisted
              ? "bg-black text-white"
              : "bg-gray-200 hover:bg-gray-300 text-gray-900"
              }`}
          >
            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
            </svg>
            <span className="text-xs">{isWhitelisted ? getMessage("protected") : getMessage("addToWhitelist")}</span>
          </button>
        </div>

        {isBurnModeEnabled && (
          <div className="mt-2 p-2 bg-red-50 border border-red-200 rounded-lg">
            <div className="flex items-center space-x-2">
              <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse"></div>
              <span className="text-xs text-red-700 font-medium">{getMessage("burnModeEnabled")}</span>
            </div>
            <p className="text-xs text-red-600 mt-1">{getMessage("burnModeDesc")}</p>
          </div>
        )}
      </div>

      {/* Scenario Mode */}
      <div className="px-4 pb-4">
        <div className="text-sm font-medium mb-2">{getMessage("cleaningMode")}</div>
        <div className="flex bg-gray-100 rounded-lg p-1 border border-gray-200">
          {SCENARIO_MODES.map((mode) => (
            <button
              key={mode.id}
              onClick={() => setSelectedMode(mode.id)}
              className={`flex-1 px-3 py-2 text-xs font-medium rounded-md transition-colors ${selectedMode === mode.id
                ? "bg-white shadow-sm border border-gray-300"
                : "text-gray-600 hover:text-gray-900"
                }`}
            >
              {mode.name}
            </button>
          ))}
        </div>
        <div className="text-xs text-gray-600 mt-1">
          {SCENARIO_MODES.find(m => m.id === selectedMode)?.description}
        </div>
      </div>

      {/* Recent Logs */}
      <div className="flex-1 px-4 pb-4">
        <div className="flex items-center justify-between mb-2">
          <div className="text-sm font-medium">{getMessage("recentCleans")}</div>
          <button
            onClick={() => openLogsPage()}
            className="text-xs text-gray-700 hover:text-black font-medium"
          >
            {getMessage("viewAll")}
          </button>
        </div>

        <div className="space-y-2">
          {recentLogs.length > 0 ? (
            recentLogs.map((log) => (
              <button
                key={log.id}
                onClick={() => openLogsPage(log.domain)}
                className="w-full bg-gray-50 hover:bg-gray-100 rounded-lg p-2 text-left transition-colors border border-gray-200"
              >
                <div className="flex items-center justify-between">
                  <div className="text-sm font-medium truncate max-w-[200px]">
                    {log.domain}
                  </div>
                  <div className="text-xs text-gray-600">
                    {log.totalItems} {getMessage("items")}
                  </div>
                </div>
                <div className="text-xs text-gray-600 mt-1">
                  {formatTimeAgo(log.timestamp)}
                </div>
              </button>
            ))
          ) : (
            <div className="text-center text-gray-600 text-sm py-4">
              {getMessage("noCleanRecords")}
            </div>
          )}
        </div>
      </div>

      {/* Footer */}
      <div className="border-t border-gray-200 px-4 py-3">
        <div className="flex items-center justify-between">
          <button
            onClick={() => openLogsPage()}
            className="flex items-center space-x-1 text-xs text-gray-600 hover:text-black"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v4a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
            <span>{getMessage("exportLogs")}</span>
          </button>

          <button
            onClick={() => window.open("https://github.com/createitv/privacy-killer/issues")}
            className="flex items-center space-x-1 text-xs text-gray-600 hover:text-black"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
            </svg>
            <span>{getMessage("feedback")}</span>
          </button>
        </div>
      </div>
    </div>
  )
}

export default IndexPopup
