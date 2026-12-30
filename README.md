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
  - [与 useAxios 一起使用](#与-useaxios-一起使用)
  - [上传和下载](#上传和下载)
  - [监听进度和响应头](#监听进度和响应头)
  - [小程序](#小程序)
- [API 参考](#api-参考)
- [版本策略](#版本策略)
- [参与贡献](#参与贡献)
- [许可证](#许可证)

## 简介

`@uni-helper/axios-adapter` 封装了 uni-app 的 `uni.request`、`uni.downloadFile`、`uni.uploadFile` 等接口，让开发者可以在 uni-app 的各类平台上继续使用熟悉的 axios 编程范式。适配器同时为 TypeScript 项目提供全局类型扩展，补充 `upload`、`download` 以及 uni-app 专有请求参数的类型定义。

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

本适配器支持 uni-app x 蒸汽模式（vapor）的 TypeScript/JavaScript 项目。VDOM 模式与 UTS 不在支持范围内。

蒸汽模式需要 HBuilderX 5.21 及更高版本（Android）、5.11 及更高版本（iOS）、5.0 及更高版本（鸿蒙）。

`uni.request`、`uni.uploadFile`、`uni.downloadFile` 在蒸汽模式下同名同参，适配器直接调用这三个 API。详见 [uni-app x 文档](https://doc.dcloud.net.cn/uni-app-x/)。

类型增强照常可用。`AxiosRequestConfig` 的扩展取自 `uni.request` 的实参类型，随安装的 uni 类型包变化。

在应用端使用上传功能时，请通过 `filePath` 传入本地文件路径。应用端没有浏览器 `File`/`Blob`，不能依赖 `FormData`。

`onHeadersReceived` 只在运行时提供该回调时生效。应用端的上传、下载任务没有这个回调。

`data` 的类型受平台限制：应用端只接受对象、字符串，4.51 起接受 `ArrayBuffer`。axios 默认把对象序列化为 JSON 字符串，默认配置即可满足。关闭 `transformRequest` 时请自行确认 `data` 类型。

各平台的 `errMsg`、`errCode` 取值可能不同。适配器只映射已确认的取值，其余原样保留为 `AxiosError.message`。

## 安装

```bash
pnpm i @uni-helper/axios-adapter axios
```

适配器与 axios 的版本需要保持主版本号和次版本号一致。当前适配器版本为 `1.22.1`，推荐搭配 `axios@^1.22.0` 使用。

## 快速开始

```ts
import { createUniAppAxiosAdapter } from '@uni-helper/axios-adapter'
import axios from 'axios'

axios.defaults.adapter = createUniAppAxiosAdapter()
```

配置完成后，即可像往常一样使用 `axios.get`、`axios.post` 等方法发起请求。

`axios.defaults.timeout` 默认为 `0`（不超时）。适配器会把 `0`、`Infinity` 及超过 32 位定时器上限的值映射为 `2147483647` ms（避免 `uni.*` 立即超时或定时器溢出）；需要超时限制时请显式设置 `config.timeout` 或 `axios.defaults.timeout`。负数超时会在发起请求前直接以 `ETIMEDOUT` 拒绝，超时错误优先使用 `config.timeoutErrorMessage`。仅在绕过 axios 默认值直接调用适配器且未传 `timeout` 时才回退为 60 秒。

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

导入本包后，axios 的请求配置类型会自动扩展出 uni-app 专有参数，可以直接使用：

```ts
axios.get('https://example.com/get', {
  enableHttp2: true,
  enableQuic: true,
  enableCache: true,
})
```

这些参数会原样透传给 `uni.request`。类型扩展同时为 `AxiosResponse` 补充了 `cookies` 字段。

### 取消请求

```ts
const controller = new AbortController()

axios.get('/get', { signal: controller.signal })

// 需要取消时
controller.abort()
```

除 `AbortController` 外，也兼容 axios 旧版的 `CancelToken`。

### Basic Auth 用户名编码

`config.auth` 由适配器直接拼成 `Authorization: Basic ...` 请求头，行为与 axios 1.21 的 xhr/fetch 一致：密码始终按 UTF-8 编码，用户名默认按原字节发送。用户名含非 ASCII 字符时，需要显式开启 `transitional.encodeBasicAuthUsername`：

```ts
axios.get('/get', {
  auth: { username: '用户名', password: 'pwd' },
  transitional: { encodeBasicAuthUsername: true },
})
```

也可以放在实例默认值上：`axios.create({ adapter, transitional: { encodeBasicAuthUsername: true } })`。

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

适配器会把 `data` 拆成 `uni.uploadFile` 认识的 `files` 和 `formData`，并透传 `config.name`、`config.filePath`。上传时会自动移除 `Content-Type` 请求头，避免 axios 默认的 `application/json` 或缺少 boundary 的 `multipart/form-data` 覆盖底层自动生成的 boundary。H5 端只用 `files` 或 `filePath`；只传 `file` 会以 `file error` 失败，因此适配器始终传 `files`。

下载时支持通过 `config.filePath` 指定本地保存路径，微信等平台只返回 `result.filePath` 时会自动回退到该字段。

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

三种请求都接受 `onHeadersReceived`。运行时提供且已实现该回调时才会触发：H5 和 App 端的上传、下载任务会抛 `Method not implemented.`，适配器会自动跳过。`onDownloadProgress` 和 `onUploadProgress` 的事件格式与浏览器端 axios 一致（上传事件带 `upload: true`，下载事件带 `download: true`）；总长度未知或非正数时 `lengthComputable` 为 `false`。下载响应的 `headers` 为空对象，上传响应会透传运行时返回的 `header`。

### 小程序

自 axios 1.4.0 开始，axios 已对小程序环境做了部分兼容处理。要让 axios 内部的 FormData/Blob 可用，请安装 polyfill 并启用构建插件：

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

插件只在安装了对应 polyfill 时替换 axios 内部的 FormData/Blob 引用；未安装时保留 axios 1.22 自身的 `null` 回退。适配器不依赖这两个类。

小程序没有全局 FormData，上传接口也只接受文件路径：

- 上传请传 `filePath`，不要传 FormData。
- 用 `axios.post` 传 FormData 时，请求体不会变成 multipart。

如果你使用的是 Vue CLI，改用 `@uni-helper/axios-adapter/webpack` 即可。

## API 参考

### `createUniAppAxiosAdapter(options?: UserOptions): AxiosAdapter`

创建适配器实例，可直接赋值给 `axios.defaults.adapter` 或 `axios.create({ adapter })`。导入本包时会在 `Axios` 原型上挂载 `upload` 和 `download` 方法，对所有 axios 实例全局生效。

- `options`：可选配置对象。当前版本没有可配置字段，仅作预留。
- `upload`/`download` 在导入时挂载到 `Axios.prototype`。这是模块级副作用，只执行一次。
- 返回值：标准的 `AxiosAdapter` 函数。

### `axios.upload<T = any, R = AxiosResponseDefault, D = any, P = any>(url: string, data?: D, config?: AxiosRequestConfig<D, P>): Promise<R extends AxiosResponseDefault ? AxiosResponse<T, D, {}, P> : R>`

以 `uni.uploadFile` 发送上传请求。`data` 可以是 `FormData`（文件字段 + 普通字段）、`File`/`Blob`、JSON 对象字符串或普通对象（如关闭 `transformRequest` 时）。`FormData` 里的多个文件字段会全部保留。也可以用 `config.file` 传单个文件，或用 `config.files` 传文件列表。小程序和 App 需通过 `config.filePath` 传文件路径，并可通过 `config.name` 指定表单字段名。上传请求会自动移除 `Content-Type`，响应会透传运行时返回的 `header`。

`uni.request` 只能原样发送字符串和 `ArrayBuffer`。用 `axios.post`（或 `axios.postForm` 配合 `env.FormData`）传 `FormData` 或 `Blob` 会以 `ERR_NOT_SUPPORT` 拒绝，请改用 `axios.upload`。

### `axios.download<T = any, R = AxiosResponseDefault, D = any, P = any>(url: string, config?: AxiosRequestConfig<D, P>): Promise<R extends AxiosResponseDefault ? AxiosResponse<T, D, {}, P> : R>`

以 `uni.downloadFile` 发起下载请求，`response.data` 为下载文件的临时路径（`tempFilePath`，微信小程序传入 `config.filePath` 时回退为 `result.filePath`）。

泛型已与 axios 1.22 自带方法对齐：`T` 为响应数据类型，`R` 为自定义返回类型（默认 `AxiosResponseDefault`，供响应拦截器解包数据的项目指定），`D`/`P` 分别对应请求数据与 `params`。

## 版本策略

自 1.4.0 开始，请始终保持主版本号和次版本号与 axios 一致。例如当你安装了 1.21.0 版本时，你可以安装 axios 的 1.21.x 版本。这样做的目的是确保适配器始终支持最新的 axios 特性。

## 参与贡献

欢迎通过 Issue 或 Pull Request 参与改进本项目。开始前请阅读 [CONTRIBUTING.md](./CONTRIBUTING.md)，了解本地开发、测试、提交规范与架构说明。

## 许可证

[MIT](https://github.com/uni-helper/axios-adapter/blob/main/LICENSE)
