# 参与贡献

本文档说明 `@uni-helper/axios-adapter` 的目录结构、开发流程、测试方式与提交规范。

## 前置条件

- Node.js 26（由 `.node-version` 声明）
- pnpm 12（由 `packageManager` 固定）
- Git

## 仓库结构

```
axios-adapter/
├── src/                           # 适配器源码
│   ├── index.ts                   # createUniAppAxiosAdapter 入口，挂载 upload 和 download
│   ├── globalExtensions.ts        # axios 全局类型扩展
│   ├── types.ts                   # 公共类型定义
│   ├── utils.ts                   # 请求参数、响应头、超时与进度工具函数
│   ├── unplugin.ts                # 小程序构建插件
│   ├── vite.ts                    # Vite 插件导出
│   ├── webpack.ts                 # Webpack 插件导出
│   └── methods/                   # request、download、upload 与取消逻辑
├── test/                          # 自动化测试
│   ├── setup.ts                   # Vitest 全局初始化，配置 MSW 与 uni mock
│   ├── adapter.test.ts            # 适配器主流程测试
│   ├── cancel.test.ts             # 请求取消与同步失败测试
│   ├── global-extensions.test.ts  # 全局类型扩展测试
│   ├── progress-event-reducer.test.ts # 进度事件转换测试
│   ├── types.test.ts              # upload 和 download 类型契约测试
│   ├── unplugin.test.ts           # 小程序构建插件测试
│   └── utils.test.ts              # 工具函数测试
├── playground/                    # uni-app 演示工程
└── package.json
```

## 本地开发

```bash
# 1. 安装依赖（包含 playground）
pnpm install

# 2. 构建适配器产物到 dist/
pnpm run build

# 3. 监听源码变更并自动构建
pnpm run dev

# 4. 启动 H5 playground
pnpm run dev:play:h5

# 或启动微信小程序 playground
pnpm run dev:play:mp-weixin
```

`dev:play:*` 脚本在 `playground/` 目录执行对应的 `uni` 命令。

## 测试与检查

```bash
# 运行全部测试
pnpm run test

# 运行单个测试文件
pnpm run test -- test/adapter.test.ts

# 执行类型检查
pnpm run typecheck

# 执行代码规范检查
pnpm run lint

# 自动修复可修复的规范问题
pnpm run lint:fix
```

### 测试说明

- 测试框架：[Vitest](https://vitest.dev/)
- 网络模拟：[MSW](https://mswjs.io/)
- uni-app 模拟：`test/setup.ts` 通过 `vi.stubGlobal('uni', ...)` 模拟 `uni.request`、`uni.downloadFile` 和 `uni.uploadFile`，使测试在纯 Node.js 环境运行。

## 代码架构

1. **适配器入口 (`src/index.ts`)**
   - `createUniAppAxiosAdapter` 接收 `UserOptions` 并返回 `AxiosAdapter`。
   - 模块加载时在 `Axios.prototype` 上挂载 `upload` 和 `download`。
2. **请求执行 (`src/methods/`)**
   - `request.ts`：调用 `uni.request`。
   - `download.ts`：调用 `uni.downloadFile` 并返回文件路径。
   - `upload.ts`：调用 `uni.uploadFile` 并处理表单、文件与进度事件。
   - `onCanceled.ts`：统一处理 `AbortController` 和 `CancelToken`。
3. **工具函数 (`src/utils.ts`)**
   - 处理请求参数映射、Basic Auth 编码、响应头规范化、超时处理、错误映射和进度事件转换。
4. **类型扩展 (`src/globalExtensions.ts`)**
   - 从 `uni.request`、`uni.uploadFile` 和 `uni.downloadFile` 派生 `AxiosRequestConfig` 扩展字段。
   - 为 `Axios` 补充 `upload` 和 `download` 方法签名。
   - 仅支持 uni-app 和 uni-app x 蒸汽模式（TS/JS）。不支持 VDOM 模式和 UTS。
5. **构建插件 (`src/unplugin.ts`)**
   - 基于 [unplugin](https://unplugin.unjs.io/) 提供 Vite 和 Webpack 插件。
   - 在小程序构建中将 `form-data/lib/browser.js` 的 `window` 替换为 `globalThis`。
   - 仅在安装了 `miniprogram-formdata` 或 `miniprogram-blob` 时替换对应 axios 模块。

## 提交规范

1. Fork 本仓库并克隆到本地。
2. 基于 `main` 创建分支：`feat/xxx`、`fix/xxx` 或 `docs/xxx`。
3. 使用 [Conventional Commits](https://www.conventionalcommits.org/) 提交信息（例如 `fix: handle negative timeout`）。
4. 提交前运行以下检查：
   ```bash
   pnpm run lint
   pnpm run test
   pnpm run typecheck
   ```
5. 推送分支并创建 Pull Request。说明改动内容、验证结果与关联 Issue。

## Pull Request 指南

- 每个 PR 只解决一个问题或添加一个特性。
- API 变更时同步更新 `README.md` 和类型定义。
- 确认 CI 全部通过。CI 在 Ubuntu、macOS 和 Windows 的 Node 22、24、26 上运行 build、lint、test、typecheck，以及 H5 和微信小程序 playground 构建。
- 大范围改动前先创建 Issue 讨论方案。

## 发布（维护者）

1. 确认本地 `main` 与远端同步，且 CI 通过。
2. 运行 `pnpm release`（bumpp）。选择版本号后，bumpp 更新 `package.json`，创建 commit 和 `v*` tag 并推送。
3. Tag 推送会触发 `.github/workflows/release.yml`。工作流使用 changelogithub 创建 GitHub Release 并运行 `pnpm publish`。

## 行为准则

请遵守组织级 [Code of Conduct](https://github.com/uni-helper/.github/blob/main/CODE_OF_CONDUCT.md)。

如有疑问，请在 [GitHub Issues](https://github.com/uni-helper/axios-adapter/issues) 提问。
