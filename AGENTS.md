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
| `src/index.ts` | Entry — exports `createUniAppAxiosAdapter()`, mounts `upload`/`download` on `Axios.prototype` once at module load |
| `src/methods/index.ts` | `getUniAppMethod()` routes by `config.method` → `uniAppRequest` / `uniAppDownload` / `uniAppUpload` |
| `src/methods/request.ts` | `uni.request` handler — rejects `FormData`/`Blob` bodies (uni cannot send them), merges DingTalk-Android array headers, maps `request:fail timeout` to `ETIMEDOUT` and other `request:fail*` to `ERR_NETWORK`, routes the http-status `errMsg` through `settle` so `validateStatus` applies, passes `cookies` through |
| `src/methods/download.ts` | `uni.downloadFile` handler — `response.data` is `tempFilePath`, response `headers` is `{}`, `onDownloadProgress` adapted via `progressEventReducer` |
| `src/methods/upload.ts` | `uni.uploadFile` handler — merges `config.data` (`FormData`/`File`/`Blob`/JSON string), `config.file` (single file) and `config.files` (file list) into uni `files` + `formData`; response `headers` is `{}`; `onUploadProgress` adapted via `progressEventReducer` |
| `src/methods/onCanceled.ts` | CancelToken + AbortController wiring — never classifies by `instanceof Event`, because mini-program runtimes have no `Event` constructor |
| `src/utils.ts` | `resolveUniAppRequestOptions` (config → shared uni params: whitelisted uni options including an explicit `dataType`, 60s default timeout, uppercased `method`, Basic Auth header honoring `transitional.encodeBasicAuthUsername`, empty-string `url` fallback), `readUniResult` (narrows the platform-specific callback payload: errMsg/statusCode/data/header), `toAxiosError` (the one `*:fail` → AxiosError mapping all three methods share), `subscribeHeaders` (guards `onHeadersReceived`, which app upload/download tasks lack), `progressEventReducer` (upload uses `totalBytesSent`, download uses `totalBytesWritten`) |
| `src/types.ts` | Public types: `Options`, `UserOptions` (exported from the entry), `Method`, `UniNetworkRequestWithoutCallback` |
| `src/globalExtensions.ts` | Module augmentation on `axios` — extends `AxiosRequestConfig` from `Parameters<Uni['request']>[0]` (derived, so it follows the installed uni type package) plus an `onHeadersReceived` listener typed from `UniNamespace.RequestTask`; adds `upload`/`download` to `Axios` |
| `src/unplugin.ts` | Build plugin (unplugin) — see below |
| `src/vite.ts` / `src/webpack.ts` | Thin re-exports of `unplugin.vite` / `unplugin.webpack` |

### unplugin transform

Active only when `process.env.UNI_PLATFORM` includes `mp` (mini-program builds). Performs three build-time replacements:

1. `form-data/lib/browser.js`: `window` → `globalThis` (mini-programs have no `window`).
2. `axios/.../FormData.js`: import `miniprogram-formdata` if installed, else stub an empty `class FormData`.
3. `axios/.../Blob.js`: import `miniprogram-blob` if installed, else stub an empty `class Blob`.

`miniprogram-formdata` / `miniprogram-blob` are optional — detected via `local-pkg`'s `isPackageExists`; absence degrades gracefully to the empty stubs.

## Conventions

- **Linting:** @antfu/eslint-config (`type: 'lib'`), no Prettier. Committed `.vscode/settings.json` disables format-on-save and runs `source.fixAll.eslint` on save; stylistic rules are silenced in-editor but still auto-fixed.
- **Comments:** Chinese, concise, explain the "why" — match existing style.
- **Testing:** vitest + MSW for HTTP; `vi.stubGlobal('uni', mock)` in `test/setup.ts` simulates `uni.request` / `uni.downloadFile` / `uni.uploadFile` so tests run in pure Node. Prefer inline snapshots (`toMatchInlineSnapshot`).
- **Imports:** `// @ts-expect-error ignore` guards axios's undocumented internal modules (`axios/unsafe/...`).
- **Branches:** `feat/xxx`, `fix/xxx`, `docs/xxx`; Conventional Commits format.
- **Top-level names:** every module-level declaration ends up as a top-level binding in the published bundle, and mini-program runtimes load the app's scripts into one shared lexical scope. Name such bindings with the `uniApp` prefix (`uniAppUpload`, `getUniAppMethod`) instead of bare words like `upload` / `request` / `forEach`, or an app's own top-level `const upload` makes the dev build fail with "Identifier 'upload' has already been declared".
- **uni-app x scope:** Vapor mode with TS/JS only. Do not add UTS types, VDOM-only branches, or `@dcloudio/uni-app-x`.
- **Versioning:** Keep major.minor in sync with axios (adapter 1.22.x ↔ axios ^1.22.0).
