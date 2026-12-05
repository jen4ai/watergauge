# FianceSight — 全球流动性观测站 (美元 · 美股 · A股)

纯静态、零服务器成本、免 API Key 自动更新的全球流动性投研观测平台。本地与 GitHub Pages 展示效果完全一致。

## 核心能力

- **20 项高信噪比流动性指标 + 3 项基准指数**：覆盖美元流动性（6项）、美股流动性（8项）与 A股流动性（6项）。
- **VIX vs VXN 波动率共振与背离专题**：自动识别同向上行、同向下行、科技局部承压（背离A）、科技巨头避险（背离B）四象限，并渲染利差与背离阴影图。
- **自动化每周研报与下周趋势展望**：内置量化研报引擎自动生成本周三地动态总结、下周趋势研判及重点盯盘阈值清单（自动归档历史周报）。
- **周期复盘热力矩阵**：一屏对比 20 项指标的 1D / 1W / 1M 边际变化与 3 年滚动宽松分位。

## 本地运行

```bash
# 1. 安装依赖
npm install

# 2. 抓取最新公开数据并生成周报 JSON（无需任何 API Key）
npm run fetch-data

# 3. 启动本地开发服务器
npm run dev

# 4. 运行单元测试与生产构建
npm test
npm run build
```

## GitHub Pages 全自动每日更新配置

1. 将本仓库推送至 GitHub（默认分支 `main`）。
2. 在 GitHub 仓库打开 **Settings → Pages → Build and deployment → Source**，选择 **GitHub Actions**。
3. 启用内置两个工作流：
   - `.github/workflows/update-data.yml`：每个工作日北京时间 06:00 自动运行 `npm run fetch-data` 并提交最新 `public/data/`，也可在 Actions 页面点击 **Run workflow** 随时手动触发更新。
   - `.github/workflows/deploy-pages.yml`：监听 `main` 分支变动自动构建并发布到 GitHub Pages。
