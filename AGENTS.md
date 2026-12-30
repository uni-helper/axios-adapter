# @uni-helper/axios-adapter

This package is an axios adapter for uni-app. It wraps `uni.request`, `uni.downloadFile`, and `uni.uploadFile` across H5, mini-programs, and App.

## Project

- **Language and runtime:** TypeScript (`target: esnext`, `strict`). Development pins Node 26 in `.node-version`. `package.json` publishes no `engines` field.
- **Toolchain:** tsdown (build), vitest (test), MSW (HTTP mock), `@antfu/eslint-config` (lint), pnpm 12.25.1 (`packageManager`).
- **Package entries:** `.`, `./vite`, and `./webpack`. Each entry ships ESM, CJS, and bundled declaration files.
- **Supported platforms:** uni-app (JS/TS) and uni-app x vapor mode (TS/JS). VDOM mode and UTS are out of scope.
- **Peer dependencies:** `axios ^1.22.0` and optional `vite ^5.0.0` (required only for `./vite`). The catalog defines the axios range.
- **Workspace:** pnpm workspace with `playground/` as the only member. `pnpm-workspace.yaml` centralizes versions under `catalog:`.

## Commands

```bash
pnpm build                  # tsdown → dist/ (ESM + CJS + dts)
pnpm dev                    # tsdown --watch
pnpm test                   # vitest
pnpm typecheck              # tsc --noEmit (@dcloudio/types)
pnpm lint                   # eslint .
pnpm lint:fix               # eslint . --fix
pnpm dev:play:h5            # pnpm -C playground run dev:h5
pnpm build:play:h5          # pnpm -C playground run build:h5
pnpm dev:play:mp-weixin     # pnpm -C playground run dev:mp-weixin
pnpm build:play:mp-weixin   # pnpm -C playground run build:mp-weixin
```

## Architecture

| Module | Responsibility |
|---|---|
| `src/index.ts` | Exports `createUniAppAxiosAdapter()`. Mounts `upload` and `download` on `Axios.prototype` once at module load with `mergeConfig(config \|\| {}, { method, url, data })`. |
| `src/methods/index.ts` | `getUniAppMethod()` routes `config.method` to `uniAppRequest`, `uniAppDownload`, or `uniAppUpload`. |
| `src/methods/request.ts` | Calls `uni.request`. Rejects `FormData`, `Blob`, `config.env.FormData`, and tagged FormData/Blob bodies. Rejects negative timeouts before dispatch. Guards synchronous `fail`/`complete` callbacks. Normalizes DingTalk-Android array headers without mutating `result`. Routes `request:fail http status error` through `settle`. Passes `cookies` through. |
| `src/methods/download.ts` | Calls `uni.downloadFile`. Forwards `config.filePath`. Sets `response.data` to `result.tempFilePath \|\| result.filePath` and `response.headers` to `{}`. Rejects negative timeouts before dispatch. Guards synchronous `fail`/`complete` callbacks. Adapts `onDownloadProgress` with `progressEventReducer(cb, true)`. |
| `src/methods/upload.ts` | Calls `uni.uploadFile`. Forwards `config.name`. Strips `Content-Type` so the runtime sets the multipart boundary. Extracts `files` and `formData` from `FormData`, `File`/`Blob`, JSON object strings, plain objects, `config.file`, and `config.files`. Forwards normalized response `headers`. Rejects negative timeouts before dispatch. Guards synchronous `fail`/`complete` callbacks. Adapts `onUploadProgress` with `progressEventReducer(cb, false)`. |
| `src/methods/onCanceled.ts` | Wires `CancelToken` and `AbortController` signals. Checks pre-canceled state before subscribing. Assigns `this.unsubscribe` before subscribing so synchronous cancels clean up both sources. Prevents duplicate cancel calls. Never uses `instanceof Event`. |
| `src/utils.ts` | `resolveUniAppRequestOptions` maps axios config to shared uni options. It whitelists uni keys (`dataType`, `enableProfile`, `httpDNSTimeout`, `redirect`, `useHighPerformanceMode`, and others), maps `timeout: 0`/`Infinity`/overflow to `2147483647`, falls back to `60000` only when `timeout` is `undefined`, encodes Basic Auth with a pure-JS Latin-1 base64 fallback and `transitional.encodeBasicAuthUsername`, formats headers with `toJSON(true)`, and falls back empty URLs to `''`. Also exports `normalizeUniHeaders`, `createNegativeTimeoutError`, `readUniResult`, `toAxiosError` (`timeout` → `ETIMEDOUT` with `timeoutErrorMessage`, `abort` → `ECONNABORTED`, other `*:fail*` → `ERR_NETWORK`), `subscribeHeaders` (ignores missing methods and `Method not implemented.` stubs), and `progressEventReducer` (explicit direction flag, `lengthComputable: false` for non-positive totals, monotonic byte clamping). |
| `src/types.ts` | Declares `Options`, `UserOptions`, `Method`, and `UniNetworkRequestWithoutCallback`. |
| `src/globalExtensions.ts` | Augments `axios`. Extends `AxiosRequestConfig` from uni request, upload, and download options minus axios-owned colliding keys. Adds `onHeadersReceived` from `UniNamespace.RequestTask`. Adds `upload` and `download` to `Axios` with `<T, R = AxiosResponseDefault, D, P>`. |
| `src/unplugin.ts` | Defines the build plugin for mini-program builds. See below. |
| `src/vite.ts` / `src/webpack.ts` | Re-exports `unplugin.vite` and `unplugin.webpack`. `src/webpack.ts` uses an unexported inline plugin type so `dist/webpack.d.ts` has no unresolved `WebpackPluginInstance` and `dist/webpack.d.cts` emits `export =`. |

### unplugin transform

The transform runs only when `process.env.UNI_PLATFORM` contains `mp`. It converts backslashes in `id` to `/` for Windows paths. It applies up to three replacements:

1. `form-data/lib/browser.js`: replaces `window` with `globalThis`.
2. `axios/lib/platform/browser/classes/FormData.js`: replaces the module with `miniprogram-formdata` only if installed. Otherwise leaves axios 1.22's `null` fallback unchanged.
3. `axios/lib/platform/browser/classes/Blob.js`: replaces the module with `miniprogram-blob` only if installed. Otherwise leaves axios 1.22's `null` fallback unchanged.

The plugin detects `miniprogram-formdata` and `miniprogram-blob` with `local-pkg`'s `isPackageExists`.

## Conventions

- **Linting:** Use `@antfu/eslint-config` (`type: 'lib'`). Do not use Prettier. `.vscode/settings.json` disables format-on-save and runs `source.fixAll.eslint` on save.
- **Comments:** Write comments in concise ASD-STE100 Chinese. Explain why, not what.
- **Testing:** Use Vitest with MSW for HTTP. `test/setup.ts` stubs global `uni` so tests run in Node. Prefer `toMatchInlineSnapshot`.
- **Internal imports:** Put `// @ts-expect-error ignore` above `axios/unsafe/*.js` imports. Keep explicit `.js` extensions.
- **Branches and commits:** Use `feat/xxx`, `fix/xxx`, or `docs/xxx` branches. Use Conventional Commits.
- **Top-level names:** Mini-program runtimes share one lexical scope across app scripts. Prefix module-level bindings with `uniApp` (for example `uniAppUpload`, `getUniAppMethod`). Do not use bare names such as `upload`, `request`, or `forEach`.
- **uni-app x scope:** Support vapor mode with TS/JS only. Do not add UTS types, VDOM-only branches, or `@dcloudio/uni-app-x`.
- **Versioning:** Keep major and minor versions aligned with axios (`1.22.x` ↔ `axios ^1.22.0`).
