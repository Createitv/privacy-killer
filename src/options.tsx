import { useEffect, useState } from "react"
import { CleanLog } from "~lib/LogRepo"

import "~style.css"

interface Tab {
  id: string
  name: string
  icon: string
}

interface WhitelistItem {
  id: string
  domain: string
  scope: string[]
  note: string
  enabled: boolean
  addedAt: number
}

interface Settings {
  autoClean: boolean
  deepClean: boolean
  cleanCache: boolean
  cleanServiceWorker: boolean
  cleanHSTS: boolean
  minInterval: number
  confirmBeforeClean: boolean
  maxDataSize: number
}

const TABS: Tab[] = [
  { id: "rules", name: "清理规则", icon: "⚙️" },
  { id: "whitelist", name: "白名单", icon: "🛡️" },
  { id: "logs", name: "日志审计", icon: "📊" },
  { id: "labs", name: "实验功能", icon: "🧪" }
]

function OptionsPage() {
  const [activeTab, setActiveTab] = useState("rules")
  const [settings, setSettings] = useState<Settings>({
    autoClean: true,
    deepClean: false,
    cleanCache: false,
    cleanServiceWorker: false,
    cleanHSTS: false,
    minInterval: 0,
    confirmBeforeClean: false,
    maxDataSize: 10 * 1024 * 1024 // 10MB
  })
  const [whitelist, setWhitelist] = useState<WhitelistItem[]>([])
  const [logs, setLogs] = useState<CleanLog[]>([])
  const [newDomain, setNewDomain] = useState("")
  const [filterDomain, setFilterDomain] = useState("")
  const [isLoading, setIsLoading] = useState(false)

  useEffect(() => {
    loadInitialData()

    // 处理 URL 参数
    const hash = window.location.hash.slice(1)
    if (hash.includes("logs")) {
      setActiveTab("logs")
      const params = new URLSearchParams(hash.split("?")[1])
      const domain = params.get("domain")
      if (domain) {
        setFilterDomain(domain)
      }
    } else if (hash.includes("whitelist")) {
      setActiveTab("whitelist")
      const params = new URLSearchParams(hash.split("?")[1])
      const addDomain = params.get("add")
      if (addDomain) {
        setNewDomain(addDomain)
      }
    }
  }, [])

  const loadInitialData = async () => {
    try {
      // 加载设置
      const { settings: savedSettings = {} } = await chrome.storage.sync.get("settings")
      setSettings(prev => ({ ...prev, ...savedSettings }))

      // 加载白名单
      const { whitelist: savedWhitelist = [] } = await chrome.storage.sync.get("whitelist")
      setWhitelist(savedWhitelist)

      // 加载日志
      const response = await chrome.runtime.sendMessage({
        type: "GET_LOGS",
        limit: 1000
      })
      if (response.success) {
        setLogs(response.logs)
      }
    } catch (error) {
      console.error("Failed to load data:", error)
    }
  }

  const saveSettings = async (newSettings: Partial<Settings>) => {
    const updatedSettings = { ...settings, ...newSettings }
    setSettings(updatedSettings)
    await chrome.storage.sync.set({ settings: updatedSettings })
  }

  const addToWhitelist = async () => {
    if (!newDomain.trim()) return

    const newItem: WhitelistItem = {
      id: Date.now().toString(),
      domain: newDomain.trim(),
      scope: ["cookies", "localStorage", "indexedDB"],
      note: "",
      enabled: true,
      addedAt: Date.now()
    }

    const updatedWhitelist = [...whitelist, newItem]
    setWhitelist(updatedWhitelist)
    await chrome.storage.sync.set({ whitelist: updatedWhitelist })
    setNewDomain("")
  }

  const removeFromWhitelist = async (id: string) => {
    const updatedWhitelist = whitelist.filter(item => item.id !== id)
    setWhitelist(updatedWhitelist)
    await chrome.storage.sync.set({ whitelist: updatedWhitelist })
  }

  const updateWhitelistItem = async (id: string, updates: Partial<WhitelistItem>) => {
    const updatedWhitelist = whitelist.map(item =>
      item.id === id ? { ...item, ...updates } : item
    )
    setWhitelist(updatedWhitelist)
    await chrome.storage.sync.set({ whitelist: updatedWhitelist })
  }

  const exportLogs = async (format: "json" | "csv") => {
    try {
      const response = await chrome.runtime.sendMessage({
        type: "EXPORT_LOGS",
        format
      })

      if (response.success) {
        const blob = new Blob([response.data], {
          type: format === "json" ? "application/json" : "text/csv"
        })
        const url = URL.createObjectURL(blob)
        const a = document.createElement("a")
        a.href = url
        a.download = `privacy-killer-logs-${new Date().toISOString().split("T")[0]}.${format}`
        a.click()
        URL.revokeObjectURL(url)
      }
    } catch (error) {
      console.error("Failed to export logs:", error)
    }
  }

  const clearAllLogs = async () => {
    if (confirm("确定要清除所有日志吗？此操作无法撤销。")) {
      try {
        await chrome.runtime.sendMessage({ type: "CLEAR_LOGS" })
        setLogs([])
      } catch (error) {
        console.error("Failed to clear logs:", error)
      }
    }
  }

  const filteredLogs = logs.filter(log =>
    !filterDomain || log.domain.includes(filterDomain)
  )

  const renderRulesTab = () => (
    <div className="space-y-6">
      <div className="bg-white rounded-lg p-6 border border-gray-200">
        <h3 className="text-lg font-semibold mb-4">自动清理设置</h3>

        <div className="space-y-4">
          <label className="flex items-center space-x-3">
            <input
              type="checkbox"
              checked={settings.autoClean}
              onChange={(e) => saveSettings({ autoClean: e.target.checked })}
              className="w-4 h-4 text-black bg-gray-100 border-gray-300 rounded focus:ring-gray-500"
            />
            <div>
              <div className="font-medium">自动清理</div>
              <div className="text-sm text-gray-600">关闭标签页时自动清理该域名的数据</div>
            </div>
          </label>

          <label className="flex items-center space-x-3">
            <input
              type="checkbox"
              checked={settings.deepClean}
              onChange={(e) => saveSettings({ deepClean: e.target.checked })}
              className="w-4 h-4 text-black bg-gray-100 border-gray-300 rounded focus:ring-gray-500"
            />
            <div>
              <div className="font-medium">深度清理</div>
              <div className="text-sm text-gray-600">额外清理缓存和 Service Worker</div>
            </div>
          </label>

          <label className="flex items-center space-x-3">
            <input
              type="checkbox"
              checked={settings.cleanCache}
              onChange={(e) => saveSettings({ cleanCache: e.target.checked })}
              className="w-4 h-4 text-black bg-gray-100 border-gray-300 rounded focus:ring-gray-500"
            />
            <div>
              <div className="font-medium">清理缓存</div>
              <div className="text-sm text-gray-600">清理浏览器缓存数据</div>
            </div>
          </label>

          <label className="flex items-center space-x-3">
            <input
              type="checkbox"
              checked={settings.cleanServiceWorker}
              onChange={(e) => saveSettings({ cleanServiceWorker: e.target.checked })}
              className="w-4 h-4 text-black bg-gray-100 border-gray-300 rounded focus:ring-gray-500"
            />
            <div>
              <div className="font-medium">清理 Service Worker</div>
              <div className="text-sm text-gray-600">清理注册的 Service Worker</div>
            </div>
          </label>

          <label className="flex items-center space-x-3">
            <input
              type="checkbox"
              checked={settings.confirmBeforeClean}
              onChange={(e) => saveSettings({ confirmBeforeClean: e.target.checked })}
              className="w-4 h-4 text-black bg-gray-100 border-gray-300 rounded focus:ring-gray-500"
            />
            <div>
              <div className="font-medium">清理前确认</div>
              <div className="text-sm text-gray-600">清理前显示确认对话框</div>
            </div>
          </label>
        </div>
      </div>

      <div className="bg-white rounded-lg p-6 border border-gray-200">
        <h3 className="text-lg font-semibold mb-4">高级设置</h3>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-2">最小清理间隔（分钟）</label>
            <input
              type="number"
              min="0"
              max="1440"
              value={settings.minInterval}
              onChange={(e) => saveSettings({ minInterval: parseInt(e.target.value) || 0 })}
              className="w-32 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-black"
            />
            <div className="text-sm text-gray-600 mt-1">设置为 0 表示立即清理</div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">数据量警告阈值（MB）</label>
            <input
              type="number"
              min="1"
              max="1000"
              value={Math.round(settings.maxDataSize / (1024 * 1024))}
              onChange={(e) => saveSettings({ maxDataSize: (parseInt(e.target.value) || 10) * 1024 * 1024 })}
              className="w-32 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-black"
            />
            <div className="text-sm text-gray-600 mt-1">超过此大小时会显示警告</div>
          </div>
        </div>
      </div>
    </div>
  )

  const renderWhitelistTab = () => (
    <div className="space-y-6">
      <div className="bg-white rounded-lg p-6 border border-gray-200">
        <h3 className="text-lg font-semibold mb-4">添加白名单</h3>

        <div className="flex space-x-2">
          <input
            type="text"
            value={newDomain}
            onChange={(e) => setNewDomain(e.target.value)}
            placeholder="输入域名，如 example.com 或 *.example.com"
            className="flex-1 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-black"
          />
          <button
            onClick={addToWhitelist}
            disabled={!newDomain.trim()}
            className="px-4 py-2 bg-black text-white rounded-md hover:bg-gray-800 disabled:bg-gray-400"
          >
            添加
          </button>
        </div>

        <div className="text-sm text-gray-600 mt-2">
          支持通配符，如 *.example.com 匹配所有子域名
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 shadow-sm">
        <div className="px-6 py-4 border-b border-gray-200">
          <h3 className="text-lg font-semibold text-gray-900">白名单列表</h3>
          <p className="text-sm text-gray-600 mt-1">管理受保护的域名</p>
        </div>

        <div className="overflow-hidden">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">域名</th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">保护范围</th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">状态</th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">操作</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-100">
              {whitelist.map((item, index) => (
                <tr key={item.id} className={`hover:bg-gray-25 transition-colors ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50/30'}`}>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex items-center">
                      <div className="flex-shrink-0 w-2 h-2 bg-black rounded-full mr-3"></div>
                      <div>
                        <div className="text-sm font-medium text-gray-900">{item.domain}</div>
                        {item.note && (
                          <div className="text-xs text-gray-500 mt-1">{item.note}</div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex flex-wrap gap-1.5">
                      {item.scope.map((scope) => (
                        <span
                          key={scope}
                          className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-800 border border-gray-200"
                        >
                          {scope}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex items-center">
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.enabled}
                          onChange={(e) => updateWhitelistItem(item.id, { enabled: e.target.checked })}
                          className="sr-only peer"
                        />
                        <div className="w-10 h-5 bg-gray-200 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-gray-300 rounded-full peer peer-checked:after:translate-x-5 peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-black"></div>
                        <span className="ml-3 text-sm font-medium text-gray-700">
                          {item.enabled ? '已启用' : '已禁用'}
                        </span>
                      </label>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                    <button
                      onClick={() => removeFromWhitelist(item.id)}
                      className="inline-flex items-center px-3 py-1.5 border border-gray-300 rounded-md text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 hover:border-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-500 focus:border-gray-500 transition-colors"
                    >
                      <svg className="w-4 h-4 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                      删除
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {whitelist.length === 0 && (
            <div className="text-center py-16">
              <div className="inline-flex items-center justify-center w-16 h-16 bg-gray-100 rounded-full mb-4">
                <svg className="w-8 h-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                </svg>
              </div>
              <h3 className="text-lg font-medium text-gray-900 mb-2">暂无白名单项目</h3>
              <p className="text-gray-600 max-w-sm mx-auto">
                添加您信任的网站到白名单中，这些网站的数据将不会被自动清理。
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )

  const renderLogsTab = () => (
    <div className="space-y-6">
      <div className="bg-white rounded-lg p-6 border border-gray-200">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold">日志筛选</h3>
          <div className="flex space-x-2">
            <button
              onClick={() => exportLogs("json")}
              className="px-3 py-1 bg-gray-800 text-white rounded text-sm hover:bg-black"
            >
              导出 JSON
            </button>
            <button
              onClick={() => exportLogs("csv")}
              className="px-3 py-1 bg-gray-700 text-white rounded text-sm hover:bg-gray-800"
            >
              导出 CSV
            </button>
            <button
              onClick={clearAllLogs}
              className="px-3 py-1 bg-gray-900 text-white rounded text-sm hover:bg-black"
            >
              清空日志
            </button>
          </div>
        </div>

        <div className="flex space-x-2">
          <input
            type="text"
            value={filterDomain}
            onChange={(e) => setFilterDomain(e.target.value)}
            placeholder="筛选域名..."
            className="flex-1 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-black"
          />
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200">
        <div className="p-6 border-b border-gray-200">
          <h3 className="text-lg font-semibold">清理日志</h3>
          <div className="text-sm text-gray-600 mt-1">
            共 {filteredLogs.length} 条记录
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">域名</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-600 uppercase tracking-wider">时间</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-600 uppercase tracking-wider">触发方式</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-600 uppercase tracking-wider">清理结果</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">状态</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {filteredLogs.slice(0, 100).map((log) => (
                <tr key={log.id}>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm font-medium text-gray-900">{log.domain}</div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm text-gray-900">
                      {new Date(log.timestamp).toLocaleString()}
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${log.trigger === "tab_close" ? "bg-gray-200 text-gray-800" :
                      log.trigger === "manual" ? "bg-black text-white" :
                        "bg-gray-300 text-gray-800"
                      }`}>
                      {log.trigger === "tab_close" ? "关闭标签" :
                        log.trigger === "manual" ? "手动清理" :
                          log.trigger === "popup" ? "弹窗清理" : "定时清理"}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm text-gray-900">
                      {log.cleanResult.totalSize} 项
                      {log.cleanResult.cookies > 0 && ` • ${log.cleanResult.cookies} cookies`}
                      {log.cleanResult.localStorage > 0 && ` • localStorage`}
                      {log.cleanResult.indexedDB > 0 && ` • indexedDB`}
                      {log.cleanResult.cache > 0 && ` • cache`}
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${log.cleanResult.success ? "bg-black text-white" : "bg-gray-600 text-white"
                      }`}>
                      {log.cleanResult.success ? "成功" : "失败"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {filteredLogs.length === 0 && (
            <div className="text-center py-8 text-gray-600">
              暂无日志记录
            </div>
          )}
        </div>
      </div>
    </div>
  )

  const renderLabsTab = () => (
    <div className="space-y-6">
      <div className="bg-white rounded-lg p-6 border border-gray-200">
        <h3 className="text-lg font-semibold mb-4">实验功能</h3>
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-4">
          <div className="flex">
            <div className="text-yellow-600">
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
              </svg>
            </div>
            <div className="ml-3">
              <h3 className="text-sm font-medium text-yellow-800">
                实验功能警告
              </h3>
              <div className="mt-2 text-sm text-yellow-700">
                以下功能正在开发中，可能不稳定或有安全风险。请谨慎使用。
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <label className="flex items-center space-x-3">
            <input
              type="checkbox"
              checked={settings.cleanHSTS}
              onChange={(e) => saveSettings({ cleanHSTS: e.target.checked })}
              className="w-4 h-4 text-black bg-gray-100 border-gray-300 rounded focus:ring-gray-500"
            />
            <div>
              <div className="font-medium">清理 HSTS 数据</div>
              <div className="text-sm text-gray-600">清理 HTTP Strict Transport Security 设置（实验性）</div>
            </div>
          </label>
        </div>
      </div>

      <div className="bg-white rounded-lg p-6 border border-gray-200">
        <h3 className="text-lg font-semibold mb-4">关于</h3>
        <div className="space-y-2 text-sm">
          <div>版本: 0.0.1</div>
          <div>
            <a href="https://github.com/privacy-killer" className="text-gray-700 hover:text-black">
              GitHub 仓库
            </a>
          </div>
          <div>
            <a href="https://github.com/privacy-killer/issues" className="text-gray-700 hover:text-black">
              报告问题
            </a>
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-gray-200">
          <button
            onClick={() => {
              if (confirm("确定要重置所有设置吗？此操作无法撤销。")) {
                chrome.storage.sync.clear()
                chrome.storage.local.clear()
                window.location.reload()
              }
            }}
            className="px-4 py-2 bg-black text-white rounded-md hover:bg-gray-800"
          >
            重置所有设置
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="flex">
        {/* Sidebar */}
        <div className="w-64 bg-white shadow-sm border-r border-gray-200 min-h-screen">
          <div className="p-6">
            <div className="flex items-center space-x-2">
              <div className="w-8 h-8 bg-red-500 rounded-lg flex items-center justify-center">
                <span className="text-white font-bold text-sm">P</span>
              </div>
              <div>
                <div className="font-semibold text-gray-900">Privacy Killer</div>
                <div className="text-xs text-gray-600">设置与配置</div>
              </div>
            </div>
          </div>

          <nav className="mt-6">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`w-full flex items-center space-x-3 px-6 py-3 text-left hover:bg-gray-50 ${activeTab === tab.id ? "bg-gray-100 border-r-2 border-black text-black" : "text-gray-700"
                  }`}
              >
                <span className="text-lg">{tab.icon}</span>
                <span className="font-medium">{tab.name}</span>
              </button>
            ))}
          </nav>
        </div>

        {/* Main Content */}
        <div className="flex-1">
          <div className="p-8">
            <div className="max-w-4xl mx-auto">
              {activeTab === "rules" && renderRulesTab()}
              {activeTab === "whitelist" && renderWhitelistTab()}
              {activeTab === "logs" && renderLogsTab()}
              {activeTab === "labs" && renderLabsTab()}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default OptionsPage