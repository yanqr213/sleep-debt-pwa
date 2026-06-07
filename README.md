# Sleep Debt PWA

一个零构建、可离线使用的睡眠债与作息恢复计划 PWA。第一屏就是记录工具：输入每日入睡和起床时间、目标睡眠、咖啡因/运动/屏幕习惯，应用会计算睡眠时长、每日睡眠债、滚动睡眠债、趋势、恢复建议、周报，并支持打印。

> 非医疗声明：本项目只用于个人记录、生产力规划和习惯复盘，不提供医疗诊断、治疗建议或风险评估。如果你长期失眠、白天嗜睡、打鼾严重、呼吸暂停或有其他健康担忧，请咨询合格医疗专业人士。

## 功能

- 纯 HTML/CSS/JS，无构建步骤、无框架依赖。
- 本地浏览器保存，不上传个人数据。
- 支持跨午夜睡眠计算，例如 23:30 到 07:00。
- 计算目标睡眠、每日债务、滚动债务、7 日平均、最近趋势和每周报告。
- 根据睡眠债和晚间因素生成恢复建议。
- JSON 导入/导出，CSV 导出，打印版报告。
- Web App Manifest 和 Service Worker 离线缓存，可安装为 PWA。
- Node 内置测试，无测试框架依赖。

## 快速开始

```sh
git clone https://github.com/yanqr213/sleep-debt-pwa.git
cd sleep-debt-pwa
npm test
```

直接打开 `index.html` 即可使用。为了更接近真实 PWA 行为，也可以用任意静态服务器打开目录：

```sh
npx serve .
```

项目没有构建步骤，也不会生成生产目录。

## 使用工作流

1. 每天记录日期、入睡时间、起床时间和目标睡眠小时数。
2. 勾选可能影响入睡或睡眠质量的晚间因素：较晚咖啡因、较晚高强度运动、较晚屏幕时间。
3. 查看当前滚动睡眠债和 7 日平均。
4. 按恢复建议逐步补回睡眠债，避免一次性大幅改变作息。
5. 每周查看报告，导出 JSON 备份或 CSV 做进一步分析。
6. 需要分享或复盘时使用打印按钮生成纸面报告。

## 数据与隐私

数据存储在浏览器 `localStorage` 中。卸载浏览器、清除站点数据或更换设备可能导致数据丢失。建议定期导出 JSON 备份。JSON 导入会按日期合并记录，同一天的新记录会覆盖旧记录。

## 测试

```sh
npm test
node --check app.js
node --check sleep.js
node --check sw.js
node --check tests/smoke.test.js
```

CI 会运行同样的测试和语法检查。测试覆盖时间解析、跨午夜、滚动债务、趋势、周报、JSON 导入导出、CSV 转义、Manifest 与 Service Worker 钩子。

## 部署

把整个目录部署到任意静态托管服务即可，例如 GitHub Pages、Netlify、Cloudflare Pages 或普通静态服务器。因为 service worker 使用相对路径，项目可以部署在域名根路径或子路径。

部署后请确认：

- 通过 HTTPS 访问，或在 localhost 测试。
- `manifest.webmanifest` 可访问。
- `sw.js` 与页面位于同一目录作用域。
- 浏览器 DevTools 中 Application 面板显示 service worker 已激活。

## 限制

- 睡眠债算法是简单的目标差额滚动模型，不等同于临床睡眠评估。
- 没有账户系统和云同步。
- `localStorage` 容量有限，不适合存储大量多年笔记。
- 离线缓存只缓存应用壳，不缓存外部服务，因为项目没有外部依赖。
- 习惯因素只用于提醒和复盘，不代表因果判断。

## English

Sleep Debt PWA is a zero-build offline web app for personal sleep debt tracking and routine recovery planning. The first screen is the tool itself: log bedtime, wake time, target sleep, caffeine, late exercise, late screen use, and notes. The app calculates sleep duration, daily debt, rolling debt, trend, recovery suggestions, weekly reports, exports, and a print-friendly report.

Medical disclaimer: this project is for self-tracking, productivity planning, and habit reflection only. It does not diagnose, treat, or replace advice from a qualified medical professional. If you have persistent insomnia, daytime sleepiness, severe snoring, suspected sleep apnea, or other health concerns, seek professional care.

### Features

- Plain HTML, CSS, and JavaScript. No build step.
- Local browser storage only.
- Cross-midnight sleep calculation.
- Daily sleep debt, rolling debt, 7-day average, trend chart, and weekly report.
- Recovery suggestions based on current debt and logged evening factors.
- JSON import/export, CSV export, and print report.
- PWA manifest and service worker offline shell cache.
- Node built-in test suite.

### Quick Start

```sh
git clone https://github.com/yanqr213/sleep-debt-pwa.git
cd sleep-debt-pwa
npm test
```

Open `index.html` directly, or serve the folder with any static server for closer PWA behavior:

```sh
npx serve .
```

### Workflow

1. Log date, bedtime, wake time, and target sleep hours.
2. Mark evening factors such as late caffeine, late intense exercise, or late screen use.
3. Review rolling debt and 7-day average.
4. Follow small recovery steps instead of making drastic schedule changes.
5. Review the weekly report and export JSON or CSV when needed.
6. Print a report for reflection or coaching conversations.

### Tests

```sh
npm test
node --check app.js
node --check sleep.js
node --check sw.js
node --check tests/smoke.test.js
```

### Deployment

Deploy the full folder to any static host such as GitHub Pages, Netlify, Cloudflare Pages, or a regular static web server. The service worker uses relative paths, so the app can live at the domain root or under a subpath.

### Limitations

- The sleep debt model is a simple target-difference rolling model, not a clinical assessment.
- No accounts or cloud sync.
- Browser storage may be cleared by the user, browser, or device policies.
- Habit flags are for reflection only and do not prove causality.

## License

MIT
