export interface CleanResult {
  cookies: number
  localStorage: number
  indexedDB: number
  cache: number
  serviceWorker: number
  totalSize: number
  success: boolean
  errors: string[]
}

export interface DomainData {
  cookies: number
  localStorage: number
  indexedDB: number
  cache: number
  totalSize: number
}

export interface CleanSettings {
  autoClean: boolean
  deepClean: boolean
  cleanCache: boolean
  cleanServiceWorker: boolean
  cleanHSTS: boolean
  minInterval: number
  confirmBeforeClean: boolean
}

export class CleanEngine {
  async getDomainData(domain: string): Promise<DomainData> {
    const data: DomainData = {
      cookies: 0,
      localStorage: 0,
      indexedDB: 0,
      cache: 0,
      totalSize: 0
    }

    try {
      // 获取 Cookies 数量
      const cookies = await chrome.cookies.getAll({ domain })
      data.cookies = cookies.length

      // 估算 localStorage 大小
      try {
        const tabs = await chrome.tabs.query({ url: `*://${domain}/*` })
        if (tabs.length > 0) {
          const results = await chrome.scripting.executeScript({
            target: { tabId: tabs[0].id! },
            func: () => {
              try {
                let size = 0
                for (let key in localStorage) {
                  if (localStorage.hasOwnProperty(key)) {
                    size += localStorage[key].length + key.length
                  }
                }
                return { localStorage: size, count: localStorage.length }
              } catch {
                return { localStorage: 0, count: 0 }
              }
            }
          })
          if (results[0]?.result) {
            data.localStorage = results[0].result.count
            data.totalSize += results[0].result.localStorage
          }
        }
      } catch (error) {
        console.warn("Could not access localStorage:", error)
      }

      // 估算总大小
      data.totalSize += cookies.length * 100 // 假设每个 cookie 100 字节

    } catch (error) {
      console.error("Error getting domain data:", error)
    }

    return data
  }

  async cleanDomain(domain: string, settings: CleanSettings): Promise<CleanResult> {
    const result: CleanResult = {
      cookies: 0,
      localStorage: 0,
      indexedDB: 0,
      cache: 0,
      serviceWorker: 0,
      totalSize: 0,
      success: true,
      errors: []
    }

    try {
      // 清理 Cookies
      const cookies = await chrome.cookies.getAll({ domain })
      for (const cookie of cookies) {
        try {
          await chrome.cookies.remove({
            url: `http${cookie.secure ? 's' : ''}://${cookie.domain}${cookie.path}`,
            name: cookie.name
          })
          result.cookies++
        } catch (error) {
          result.errors.push(`Failed to remove cookie: ${cookie.name}`)
        }
      }

      // 清理 localStorage 和 indexedDB
      try {
        await chrome.browsingData.removeLocalStorage({
          origins: [`https://${domain}`, `http://${domain}`]
        })
        result.localStorage = 1 // 标记已清理

        await chrome.browsingData.removeIndexedDB({
          origins: [`https://${domain}`, `http://${domain}`]
        })
        result.indexedDB = 1 // 标记已清理
      } catch (error) {
        result.errors.push(`Failed to remove storage: ${error}`)
      }

      // 深度清理
      if (settings.deepClean || settings.cleanCache) {
        try {
          await chrome.browsingData.removeCache({
            origins: [`https://${domain}`, `http://${domain}`]
          })
          result.cache = 1
        } catch (error) {
          result.errors.push(`Failed to remove cache: ${error}`)
        }
      }

      if (settings.deepClean || settings.cleanServiceWorker) {
        try {
          await chrome.browsingData.removeServiceWorkers({
            origins: [`https://${domain}`, `http://${domain}`]
          })
          result.serviceWorker = 1
        } catch (error) {
          result.errors.push(`Failed to remove service workers: ${error}`)
        }
      }

      // 计算总清理项目数
      result.totalSize = result.cookies + result.localStorage + result.indexedDB + result.cache + result.serviceWorker

    } catch (error) {
      result.success = false
      result.errors.push(`General error: ${error}`)
    }

    return result
  }

  async cleanAllDomains(settings: CleanSettings): Promise<CleanResult[]> {
    const results: CleanResult[] = []
    
    try {
      // 获取所有访问过的域名
      const history = await chrome.history.search({
        text: '',
        maxResults: 1000
      })

      const domains = new Set<string>()
      history.forEach(item => {
        if (item.url) {
          try {
            const domain = new URL(item.url).hostname
            domains.add(domain)
          } catch {}
        }
      })

      // 清理每个域名
      for (const domain of domains) {
        const result = await this.cleanDomain(domain, settings)
        results.push(result)
      }

    } catch (error) {
      console.error("Error cleaning all domains:", error)
    }

    return results
  }

  async getEstimatedSize(domain: string): Promise<number> {
    try {
      const cookies = await chrome.cookies.getAll({ domain })
      return cookies.length * 100 // 估算大小
    } catch {
      return 0
    }
  }
}