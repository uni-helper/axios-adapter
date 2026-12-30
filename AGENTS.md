# @uni-helper/axios-adapter

Axios adapter for uni-app — wraps `uni.request`, `uni.downloadFile`, `uni.uploadFile` so axios works across all uni-app platforms (H5, Mini Programs, App).

## Project

- **Language/runtime:** TypeScript (`target: esnext`, `strict`). Dev pins Node 26 via `.node-version`; no `engines` field is published, so consumers face no enforced Node floor (CONTRIBUTING names 26 as the dev minimum).
- **Toolchain:** tsdown (build), vitest (test), MSW (mock), @antfu/eslint-config (lint), pnpm 12.25.1 (pinned via `packageManager`).
- **Package:** `@uni-helper/axios-adapter` — three entry points (`.` / `./vite` / `./webpack`), each shipped dual ESM + CJS with bundled `.d.ts`.
- **Platforms:** uni-app (JS/TS) and uni-app x vapor mode (TS/JS). VDOM mode and UTS are not supported.
- **Peer deps:** `axios ^1.22.0`, `vite ^5.0.0` (optional — only the `./vite` entry needs it). The axios range comes from the catalog.
- **Workspace:** pnpm workspace with `playground/` as the only member; versions centralized via `catalog:` in `pnpm-workspace.yaml`.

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

| Module | Role |
|---|---|
| `src/index.ts` | Entry — exports `createUniAppAxiosAdapter()`, mounts `upload`/`download` on `Axios.prototype` once at module load using `mergeConfig(config \|\| {}, { method, url, data })` |
| `src/methods/index.ts` | `getUniAppMethod()` routes by `config.method` → `uniAppRequest` / `uniAppDownload` / `uniAppUpload` |
| `src/methods/request.ts` | `uni.request` handler — rejects `FormData`/`Blob` bodies (including `config.env.FormData` and tagged objects), rejects negative timeouts before dispatch, guards synchronous `fail`/`complete`, normalizes DingTalk-Android array headers without mutating `result`, routes the http-status `errMsg` through `settle` so `validateStatus` applies, passes `cookies` through |
| `src/methods/download.ts` | `uni.downloadFile` handler — forwards `config.filePath`, `response.data` uses `tempFilePath \|\| filePath`, response `headers` is `{}`, rejects negative timeouts before dispatch, guards synchronous `fail`/`complete`, `onDownloadProgress` adapted via `progressEventReducer(cb, true)` |
| `src/methods/upload.ts` | `uni.uploadFile` handler — forwards `config.name`, strips `Content-Type` so multipart boundary is generated natively, merges `config.data` (`FormData`/`File`/`Blob`/plain-object JSON string/plain object), `config.file`, and `config.files` into uni `files` + `formData`; forwards normalized response `headers`; rejects negative timeouts before dispatch; guards synchronous `fail`/`complete`; `onUploadProgress` adapted via `progressEventReducer(cb, false)` |
| `src/methods/onCanceled.ts` | CancelToken + AbortController wiring — checks pre-canceled state before subscribing, sets `unsubscribe` before subscribing so synchronous cancels clean up both sources, guards duplicate cancel calls, never classifies by `instanceof Event` |
| `src/utils.ts` | `resolveUniAppRequestOptions` (config → shared uni params: whitelisted uni options including `dataType`/`enableProfile`/`httpDNSTimeout`/`redirect`/`useHighPerformanceMode`, `timeout: 0`/`Infinity`/overflow mapped to `2147483647`, standalone `undefined` fallback 60s, Basic Auth with pure-JS Latin-1 base64 fallback when `btoa` is missing and `transitional.encodeBasicAuthUsername`, `toJSON(true)` headers, empty-string `url` fallback), `normalizeUniHeaders`, `createNegativeTimeoutError`, `readUniResult`, `toAxiosError` (`timeout` → `ETIMEDOUT` honoring `timeoutErrorMessage`, `abort` → `ECONNABORTED`, other `*:fail*` → `ERR_NETWORK`), `subscribeHeaders` (guards missing or `Method not implemented.` stubs), `progressEventReducer` (explicit direction flag, unknown/non-positive totals → `lengthComputable: false`, monotonic byte clamping) |
| `src/types.ts` | Public types: `Options`, `UserOptions` (exported from the entry), `Method`, `UniNetworkRequestWithoutCallback` |
| `src/globalExtensions.ts` | Module augmentation on `axios` — extends `AxiosRequestConfig` from uni request/upload/download parameters excluding axios-owned colliding keys plus `onHeadersReceived` typed from `UniNamespace.RequestTask`; adds `upload`/`download` to `Axios` with `<T, R = AxiosResponseDefault, D, P>` |
| `src/unplugin.ts` | Build plugin (unplugin) — see below |
| `src/vite.ts` / `src/webpack.ts` | Thin re-exports of `unplugin.vite` / `unplugin.webpack` (`webpack.ts` uses a self-contained structural plugin type so `.d.ts` has no unresolved `WebpackPluginInstance`) |

### unplugin transform

Active only when `process.env.UNI_PLATFORM` includes `mp` (mini-program builds). Normalizes backslashes in `id` for Windows compatibility and performs up to three build-time replacements:

1. `form-data/lib/browser.js`: `window` → `globalThis` (mini-programs have no `window`).
2. `axios/lib/platform/browser/classes/FormData.js`: replaced with `miniprogram-formdata` **only if installed**; otherwise left untouched so axios 1.22's `null` fallback remains intact.
3. `axios/lib/platform/browser/classes/Blob.js`: replaced with `miniprogram-blob` **only if installed**; otherwise left untouched so axios 1.22's `null` fallback remains intact.

`miniprogram-formdata` / `miniprogram-blob` are optional — detected via `local-pkg`'s `isPackageExists`.

## Conventions

- **Linting:** @antfu/eslint-config (`type: 'lib'`), no Prettier. Committed `.vscode/settings.json` disables format-on-save and runs `source.fixAll.eslint` on save; stylistic rules are silenced in-editor but still auto-fixed.
- **Comments:** Chinese, concise, explain the "why" — match existing style.
- **Testing:** vitest + MSW for HTTP; `vi.stubGlobal('uni', mock)` in `test/setup.ts` simulates `uni.request` / `uni.downloadFile` / `uni.uploadFile` so tests run in pure Node. Prefer inline snapshots (`toMatchInlineSnapshot`).
- **Imports:** `// @ts-expect-error ignore` guards axios's undocumented internal modules (`axios/unsafe/...`).
- **Branches:** `feat/xxx`, `fix/xxx`, `docs/xxx`; Conventional Commits format.
- **Top-level names:** every module-level declaration ends up as a top-level binding in the published bundle, and mini-program runtimes load the app's scripts into one shared lexical scope. Name such bindings with the `uniApp` prefix (`uniAppUpload`, `getUniAppMethod`) instead of bare words like `upload` / `request` / `forEach`, or an app's own top-level `const upload` makes the dev build fail with "Identifier 'upload' has already been declared".
- **uni-app x scope:** Vapor mode with TS/JS only. Do not add UTS types, VDOM-only branches, or `@dcloudio/uni-app-x`.
- **Versioning:** Keep major.minor in sync with axios (adapter 1.22.x ↔ axios ^1.22.0).
