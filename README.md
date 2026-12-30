<a href="https://github.com/uni-helper/axios-adapter"><img src="https://cdn.jsdelivr.net/gh/uni-helper/axios-adapter@main/banner.svg" alt="banner" width="100%"/></a>

# @uni-helper/axios-adapter

<p align="center">
  <img src="https://cdn.jsdelivr.net/gh/uni-helper/axios-adapter@main/logo.svg" alt="logo" width="256" height="256" />
</p>

<p align="center">
  <a href="https://github.com/uni-helper/axios-adapter/blob/main/LICENSE"><img src="https://img.shields.io/github/license/uni-helper/axios-adapter?style=for-the-badge&labelColor=005947&color=eee" alt="License"></a>
  <a href="https://github.com/uni-helper/axios-adapter/stargazers"><img src="https://img.shields.io/github/stars/uni-helper/axios-adapter?style=for-the-badge&labelColor=005947&color=eee" alt="GitHub Stars"></a>
  <a href="https://npmx.dev/package/@uni-helper/axios-adapter"><img src="https://img.shields.io/npm/v/@uni-helper/axios-adapter?style=for-the-badge&labelColor=005947&color=eee" alt="NPM version"></a>
  <a href="https://npmx.dev/package/@uni-helper/axios-adapter"><img src="https://img.shields.io/npm/dm/@uni-helper/axios-adapter?style=for-the-badge&labelColor=005947&color=eee" alt="npm downloads"></a>
</p>
<p align="center">
  <a href="https://github.com/kejunmao"><img src="https://img.shields.io/badge/Author-KeJun-blue?style=for-the-badge" alt="Author"></a>
  <a href="https://github.com/ModyQyW"><img src="https://img.shields.io/badge/Maintainer-ModyQyW-blue?style=for-the-badge" alt="Maintainer"></a>
</p>

适用于 Vue2 和 Vue3 的 [uni-app](https://uniapp.dcloud.net.cn/) [axios](https://github.com/axios/axios) 适配器，同时支持 uni-app x 蒸汽模式。

不想看文档？直接问 AI 🤖 <a href="https://deepwiki.com/uni-helper/axios-adapter"><img src="https://deepwiki.com/badge.svg" alt="Ask DeepWiki"></a>

> **请考虑持续[赞助](https://github.com/ModyQyW/sponsors)以维持该项目的持续健康发展，非常感谢！🙏**

## 目录

- [简介](#简介)
- [平台兼容性](#平台兼容性)
- [安装](#安装)
- [快速开始](#快速开始)
- [使用](#使用)
  - [创建自定义实例](#创建自定义实例)
  - [传递 uni-app 专有参数](#传递-uni-app-专有参数)
  - [取消请求](#取消请求)
  - [Basic Auth 用户名编码](#basic-auth-用户名编码)
  - [与 useAxios 一起使用](#与-useaxios-一起使用)
  - [上传和下载](#上传和下载)
  - [监听进度和响应头](#监听进度和响应头)
  - [小程序](#小程序)
- [API 参考](#api-参考)
- [版本策略](#版本策略)
- [参与贡献](#参与贡献)
- [许可证](#许可证)

## 简介

`@uni-helper/axios-adapter` 封装 `uni.request`、`uni.downloadFile` 和 `uni.uploadFile`。开发者可以在 uni-app 各平台上使用 axios API。适配器同时提供全局 TypeScript 类型扩展，补充 `upload`、`download` 和 uni-app 专有请求参数的类型。

## 平台兼容性

| Vue 版本 | 支持情况 |
| -------- | -------- |
| Vue 2    | √        |
| Vue 3    | √        |

| App                                      | 快应用 | 微信小程序 | 支付宝小程序 | 百度小程序 | 字节小程序 | QQ 小程序 |
| ---------------------------------------- | ------ | ---------- | ------------ | ---------- | ---------- | --------- |
| HBuilderX 3.4.8<br/>app-vue<br/>app-nvue | √      | √          | √            | √          | √          | √         |

| 钉钉小程序 | 快手小程序 | 飞书小程序 | 京东小程序 |
| ---------- | ---------- | ---------- | ---------- |
| √          | √          | √          | √          |

| H5-Safari | Android Browser | 微信浏览器(Android) | QQ 浏览器(Android) | Chrome | IE  | Edge | Firefox | PC-Safari |
| --------- | --------------- | ------------------- | ------------------ | ------ | --- | ---- | ------- | --------- |
| √         | √               | √                   | √                  | √      | √   | √    | √       | √         |

### 适配 uni-app x（蒸汽模式）

本适配器支持 uni-app x 蒸汽模式（vapor）的 TypeScript 和 JavaScript 项目。不支持 VDOM 模式和 UTS。

蒸汽模式最低要求如下：
- Android：HBuilderX 5.21
- iOS：HBuilderX 5.11
- 鸿蒙：HBuilderX 5.0

蒸汽模式中的 `uni.request`、`uni.uploadFile` 和 `uni.downloadFile` 与 uni-app 同名同参。适配器直接调用这三个 API。详见 [uni-app x 文档](https://doc.dcloud.net.cn/uni-app-x/)。

全局类型扩展可正常使用。`AxiosRequestConfig` 的扩展类型派生自 `uni.request`、`uni.uploadFile` 和 `uni.downloadFile` 的参数类型，会随安装的 uni 类型包更新。

在 App 端上传文件时，请通过 `config.filePath` 传入本地文件路径。App 端没有浏览器 `File` 或 `Blob`，请勿依赖 `FormData`。

`onHeadersReceived` 仅在运行时已实现该回调时生效。H5 和 App 端的上传、下载任务会抛出 `Method not implemented.`，适配器会自动跳过。

App 端 `data` 只接受对象、字符串以及 4.51 起的 `ArrayBuffer`。axios 默认将对象序列化为 JSON 字符串，默认配置即可使用。关闭 `transformRequest` 时，请自行确认 `data` 类型。

各平台的 `errMsg` 和 `errCode` 取值存在差异。适配器只映射已确认的取值，其余错误文案保留在 `AxiosError.message` 中。

## 安装

```bash
pnpm i @uni-helper/axios-adapter axios
```

适配器与 axios 必须保持相同的主版本号和次版本号。当前适配器版本为 `1.22.1`。请安装 `axios@^1.22.0`。

## 快速开始

```ts
import { createUniAppAxiosAdapter } from '@uni-helper/axios-adapter'
import axios from 'axios'

axios.defaults.adapter = createUniAppAxiosAdapter()
```

配置完成后，使用 `axios.get`、`axios.post` 等方法发起请求。

`axios.defaults.timeout` 默认为 `0`（不超时）。适配器将 `0`、`Infinity` 和超过 32 位上限的值映射为 `2147483647` ms，避免 `uni.*` 立即超时或定时器溢出。需要超时限制时，请显式设置 `config.timeout` 或 `axios.defaults.timeout`。负数超时在发起请求前直接以 `ETIMEDOUT` 拒绝。超时错误优先使用 `config.timeoutErrorMessage`。仅在直接调用适配器且未传 `timeout` 时，才使用 `60000` ms 回退值。

## 使用

### 创建自定义实例

```ts
import { createUniAppAxiosAdapter } from '@uni-helper/axios-adapter'
import axios from 'axios'

const instance = axios.create({
  adapter: createUniAppAxiosAdapter()
})
```

### 传递 uni-app 专有参数

导入本包后，类型扩展会自动为 `AxiosRequestConfig` 添加 uni-app 专有参数。开发者可以直接传入这些参数：

```ts
axios.get('https://example.com/get', {
  enableHttp2: true,
  enableQuic: true,
  enableCache: true,
})
```

适配器会将白名单中的 uni-app 专有参数透传给底层 API。类型扩展还会为 `AxiosResponse` 添加 `cookies` 字段。

### 取消请求

```ts
const controller = new AbortController()

axios.get('/get', { signal: controller.signal })

// 需要取消时
controller.abort()
```

适配器支持 `AbortController` 和旧版 axios `CancelToken`。

### Basic Auth 用户名编码

适配器直接根据 `config.auth` 生成 `Authorization: Basic ...` 请求头。编码行为与 axios 1.22 的 xhr/fetch 适配器一致。密码始终按 UTF-8 编码。用户名默认按原始字节发送。如果用户名包含非 ASCII 字符，请显式开启 `transitional.encodeBasicAuthUsername`：

```ts
axios.get('/get', {
  auth: { username: '用户名', password: 'pwd' },
  transitional: { encodeBasicAuthUsername: true },
})
```

也可以在实例默认值中开启此选项：`axios.create({ adapter, transitional: { encodeBasicAuthUsername: true } })`。

### 与 [useAxios](https://vueuse.org/integrations/useAxios/) 一起使用

```ts
import { createUniAppAxiosAdapter } from '@uni-helper/axios-adapter'
import axios from 'axios'

axios.defaults.adapter = createUniAppAxiosAdapter()
const { data, isFinished } = useAxios('/posts')
```

### 上传和下载

```ts
// 下载
axios.download('/')
// or
axios.request({
  url: '/',
  method: 'download',
})

// 上传：FormData 里的文件字段用作文件，其余字段用作表单字段
const form = new FormData()
form.append('file', new File([
  new Blob()
], 'fake file'))
form.append('tag', 'v1')
axios.upload('/', form)

// 也可以直接传 File/Blob，等同于一个名为 file 的文件字段
axios.upload('/', new File([
  new Blob()
], 'fake file'))

// 小程序和 App 用文件路径，可同时传普通对象作为 formData 字段
axios.upload('/upload', { tag: 'v1' }, {
  filePath: '/tmp/fake-file',
  name: 'file',
})
```

适配器将 `data` 拆分为 `uni.uploadFile` 所需的 `files` 和 `formData`。适配器同时透传 `config.name` 和 `config.filePath`。上传时，适配器自动移除 `Content-Type` 请求头。此操作避免 axios 默认的 `application/json` 或缺少 boundary 的 `multipart/form-data` 覆盖底层生成的 boundary。H5 端只接受 `files` 或 `filePath`，只传 `file` 会报 `file error`。因此，适配器始终使用 `files` 字段。

下载时，可以通过 `config.filePath` 指定本地保存路径。如果微信等平台只返回 `result.filePath`，适配器会自动使用该字段作为 `response.data`。

### 监听进度和响应头

```ts
axios.download('/file', {
  onHeadersReceived(result) {
    console.log(result.header)
  },
  onDownloadProgress(progressEvent) {
    console.log(progressEvent.loaded, progressEvent.total)
  },
})

axios.upload('/upload', data, {
  onUploadProgress(progressEvent) {
    console.log(progressEvent.loaded, progressEvent.total)
  },
})
```

三种请求均接受 `onHeadersReceived`。仅在运行时已实现该回调时触发。H5 和 App 端的上传、下载任务会抛出 `Method not implemented.`，适配器会自动跳过。`onDownloadProgress` 和 `onUploadProgress` 返回与浏览器 axios 一致的事件对象。上传事件包含 `upload: true`，下载事件包含 `download: true`。总长度未知或非正数时，`lengthComputable` 为 `false`。下载响应的 `headers` 为空对象。上传响应会透传运行时返回的 `header`。

### 小程序

自 axios 1.4.0 起，axios 已兼容部分小程序环境。如需启用 axios 内部的 `FormData` 和 `Blob`，请安装 polyfill 并启用构建插件：

```bash
pnpm add miniprogram-formdata miniprogram-blob
```

```ts
// vite.config.js
import uniAxiosAdapter from '@uni-helper/axios-adapter/vite'

export default {
  plugins: [
    uniAxiosAdapter()
  ]
}
```

插件仅在安装了对应 polyfill 时替换 axios 内部的 `FormData` 和 `Blob` 模块。未安装时，保留 axios 1.22 的 `null` 回退。适配器本身不依赖这两个类。

小程序没有全局 `FormData`，上传接口只接受文件路径：

- 调用上传接口时传入 `filePath`，不要传入 `FormData`。
- 通过 `axios.post` 传入 `FormData` 时，请求体不会转换为 multipart。

使用 Vue CLI 时，改用 `@uni-helper/axios-adapter/webpack`。

## API 参考

### `createUniAppAxiosAdapter(options?: UserOptions): AxiosAdapter`

创建适配器函数，可赋值给 `axios.defaults.adapter` 或传入 `axios.create({ adapter })`。模块加载时，适配器在 `Axios.prototype` 上挂载 `upload` 和 `download`，对所有 axios 实例生效。

- `options`：可选配置对象。当前为空，仅作预留。
- 副作用：模块加载时在 `Axios.prototype` 上挂载 `upload` 和 `download`。此操作只执行一次。
- 返回值：标准 `AxiosAdapter` 函数。

### `axios.upload<T = any, R = AxiosResponseDefault, D = any, P = any>(url: string, data?: D, config?: AxiosRequestConfig<D, P>): Promise<R extends AxiosResponseDefault ? AxiosResponse<T, D, {}, P> : R>`

使用 `uni.uploadFile` 发送上传请求。`data` 支持以下类型：`FormData`、`File`/`Blob`、JSON 对象字符串或普通对象（例如关闭 `transformRequest` 时）。`FormData` 中的多个文件字段会全部保留。可以通过 `config.file` 传入单个文件，或通过 `config.files` 传入文件列表。小程序和 App 端请通过 `config.filePath` 传入文件路径，通过 `config.name` 指定表单字段名。适配器会自动移除 `Content-Type`，并透传响应 `header`。

`uni.request` 只能原样发送字符串和 `ArrayBuffer`。通过 `axios.post`（或配合 `env.FormData` 的 `axios.postForm`）传入 `FormData` 或 `Blob` 会以 `ERR_NOT_SUPPORT` 拒绝。请改用 `axios.upload`。

### `axios.download<T = any, R = AxiosResponseDefault, D = any, P = any>(url: string, config?: AxiosRequestConfig<D, P>): Promise<R extends AxiosResponseDefault ? AxiosResponse<T, D, {}, P> : R>`

使用 `uni.downloadFile` 发起下载请求。`response.data` 为下载文件的临时路径 `tempFilePath`。微信小程序传入 `config.filePath` 时，回退为 `result.filePath`。

泛型参数与 axios 1.22 内置方法一致：
- `T`：响应数据类型。
- `R`：自定义返回类型，默认为 `AxiosResponseDefault`。响应拦截器解包数据时可指定此参数。
- `D`：请求数据类型。
- `P`：`params` 类型。

## 版本策略

自 1.4.0 起，适配器与 axios 保持相同的主版本号和次版本号。例如，适配器版本为 `1.22.x` 时，请安装 `axios@1.22.x`。

## 参与贡献

欢迎提交 Issue 或 Pull Request。提交前请阅读 [CONTRIBUTING.md](./CONTRIBUTING.md)，了解开发流程、测试方法和提交规范。

## 许可证

[MIT](https://github.com/uni-helper/axios-adapter/blob/main/LICENSE)
