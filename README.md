# Privacy Killer – Auto Clean

<div align="center">
  <img src="assets/icon.png" alt="Privacy Killer Logo" width="128" height="128">
  <h1>Privacy Killer</h1>
  <p><strong>用完即焚的浏览器隐私管家</strong></p>
  <p>专为需要不留任何痕迹的重度隐私用户设计，用最小操作成本实现最大数据清理力度。</p>
</div>

## ✨ 核心特性

### 🔥 自动清理
- **标签页关闭即清理**：关闭任何标签页时，立即清除该域名下所有 Cookie、localStorage、IndexedDB
- **可选深度清理**：清除 Cache 和 Service Worker
- **白名单保护**：常用站点可加入白名单，避免误删登录态

### 📊 可视化报告
- **实时数据展示**：圆环图显示当前域名数据量分布
- **清理通知**：每次清理后弹出桌面通知，点击查看详细清单
- **历史记录**：完整的清理日志，支持筛选和导出

### ⚙️ 灵活配置
- **三种清理模式**：标准、深度、自定义
- **智能白名单**：支持通配符域名匹配
- **详细设置**：清理间隔、数据量警告等高级选项

## 🚀 快速开始

### 安装
1. 从 [Releases](../../releases) 页面下载最新版本
2. Chrome/Edge: 下载 `privacy-killer-vX.X.X-chrome.zip`
3. Firefox: 下载 `privacy-killer-vX.X.X-firefox.zip`
4. 解压并加载到浏览器（详见下方安装指南）

**Chrome/Edge 安装:**
1. 打开 `chrome://extensions/`
2. 开启"开发者模式"  
3. 点击"加载已解压的扩展程序"，选择解压后的文件夹

**Firefox 安装:**
1. 打开 `about:addons`
2. 点击设置图标 → "从文件安装附加组件"
3. 选择下载的 zip 文件（无需解压）

### 使用
1. **一键清理**：点击工具栏图标 → "一键清理"
2. **自动清理**：正常浏览，关闭标签页时自动清理
3. **白名单管理**：右键点击扩展图标 → "选项" → "白名单"
4. **查看日志**：扩展选项页面 → "日志审计"

## 🛠️ 开发

### 技术栈
- **框架**: Plasmo (Chrome 扩展开发框架)
- **前端**: React + TypeScript + Tailwind CSS
- **存储**: Chrome Storage API + IndexedDB
- **构建**: Vite + PostCSS

### 开发环境设置
```bash
# 安装依赖
pnpm install

# 开发模式
pnpm dev

# 构建
pnpm build

# 打包
pnpm package
```

### 自动化发布
项目配置了 GitHub Actions 自动化流程：

**发布新版本：**
```bash
# 创建并推送标签，会自动触发打包和发布
git tag v0.0.2
git push origin v0.0.2
```

**自动化流程：**
- 🏗️ 自动构建 Chrome 和 Firefox 版本
- 📦 打包成 zip 文件
- 🚀 发布到 GitHub Releases
- 📄 生成详细的发布说明
- ✅ 构建验证（PR 和主分支推送时）

### 项目结构
```
src/
├── background.ts           # Service Worker 后台脚本
├── popup.tsx              # 扩展弹窗界面
├── options.tsx            # 选项页面
├── lib/                   # 核心功能库
│   ├── CleanEngine.ts     # 清理引擎
│   ├── LogRepo.ts         # 日志仓库
│   └── Notifier.ts        # 通知中心
├── _locales/              # 国际化文件
│   ├── zh_CN/
│   ├── en/
│   └── ja/
└── style.css              # 全局样式
```

## 🔐 隐私与安全

Privacy Killer 严格遵循隐私保护原则：

- **本地处理**：所有数据清理在本地进行，不会上传任何用户数据
- **最小权限**：仅申请必要的浏览器权限
- **透明操作**：所有清理操作都有详细日志记录
- **开源代码**：完全开源，欢迎审查和贡献

## 🌍 国际化

支持多语言：
- 🇨🇳 简体中文
- 🇺🇸 English
- 🇯🇵 日本語

## 📋 功能清单

### Popup 界面 (350×500px)
- [x] 当前域名数据量圆环图显示
- [x] 一键清理按钮
- [x] 白名单快捷添加
- [x] 三种清理模式切换
- [x] 最近 3 条清理日志
- [x] 快捷导出和反馈入口

### Options 页面
- [x] 清理规则配置
- [x] 白名单管理（支持通配符）
- [x] 日志审计和筛选
- [x] 实验功能开关
- [x] 数据导出 (JSON/CSV)

### 后台功能
- [x] 标签页关闭监听
- [x] 自动清理引擎
- [x] 桌面通知
- [x] 徽章状态显示
- [x] 日志持久化存储

### 高级特性
- [x] 清理前确认
- [x] 最小清理间隔
- [x] 数据量警告
- [x] 键盘快捷键支持

## 🤝 贡献

欢迎提交 Issue 和 Pull Request！

### 开发指南
1. Fork 项目
2. 创建功能分支
3. 提交更改
4. 推送到分支
5. 创建 Pull Request

## 📜 许可证

MIT License - 详见 [LICENSE](LICENSE) 文件

## 📞 联系方式

- GitHub Issues: [提交问题](https://github.com/createitv/privacy-killer/issues)
- 邮箱: privacy-killer@example.com

---

<div align="center">
  <p>如果这个项目对你有帮助，请给个 ⭐️ Star ⭐️</p>
  <p>Privacy Killer - 让隐私保护变得简单</p>
</div>
