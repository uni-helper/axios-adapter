import type { AxiosProgressEvent, AxiosRequestConfig, InternalAxiosRequestConfig, RawAxiosHeaders } from 'axios'

import type { UniNetworkRequestWithoutCallback } from './types'

import { AxiosError, AxiosHeaders } from 'axios'

// @ts-expect-error ignore
import buildFullPath from 'axios/unsafe/core/buildFullPath.js'
// @ts-expect-error ignore
import buildURL from 'axios/unsafe/helpers/buildURL.js'
// @ts-expect-error ignore
import speedometer from 'axios/unsafe/helpers/speedometer.js'

const UNI_APP_BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

// 小程序运行时没有全局 btoa；存在时优先用原生实现，缺失时退回纯 JS Latin-1 编码。
// 超出 Latin-1 范围的字符同样抛错，由调用方统一包装为 ERR_BAD_OPTION_VALUE。
function encodeBase64Latin1(str: string): string {
  if (typeof btoa === 'function')
    return btoa(str)

  let output = ''
  for (let i = 0; i < str.length; i += 3) {
    const a = str.charCodeAt(i)
    if (a > 0xFF)
      throw new Error('The string to be encoded contains characters outside of the Latin1 range.')

    const hasB = i + 1 < str.length
    const hasC = i + 2 < str.length
    const b = hasB
      ? str.charCodeAt(i + 1)
      : 0
    const c = hasC
      ? str.charCodeAt(i + 2)
      : 0
    if (b > 0xFF || c > 0xFF)
      throw new Error('The string to be encoded contains characters outside of the Latin1 range.')

    const triplet = (a << 16) | (b << 8) | c
    output += UNI_APP_BASE64_CHARS[(triplet >> 18) & 0x3F]
    output += UNI_APP_BASE64_CHARS[(triplet >> 12) & 0x3F]
    output += hasB
      ? UNI_APP_BASE64_CHARS[(triplet >> 6) & 0x3F]
      : '='
    output += hasC
      ? UNI_APP_BASE64_CHARS[triplet & 0x3F]
      : '='
  }
  return output
}

// 把 UTF-8 字符串转成 btoa 接受的 Latin-1 字节串。
// 写法与 axios 的 encodeUTF8 相同，替代已废弃的 unescape(encodeURIComponent(...))。
function encodeUTF8(str: string): string {
  return encodeURIComponent(str).replace(
    /%([0-9A-F]{2})/gi,
    (_match, hex: string) => String.fromCharCode(Number.parseInt(hex, 16)),
  )
}

// uni 的 success/fail 回调只保证 errMsg。个别平台还会传 statusCode、data、header。
// 这里按 unknown 逐字段读取，不整体断言成 any。
export interface UniCallbackResult {
  errMsg: string
  statusCode?: number
  data?: unknown
  header?: Parameters<typeof AxiosHeaders.from>[0]
}

export function readUniResult(payload: unknown): UniCallbackResult {
  const result: UniCallbackResult = { errMsg: '' }
  if (!payload || typeof payload !== 'object')
    return result

  if ('errMsg' in payload && typeof payload.errMsg === 'string')
    result.errMsg = payload.errMsg
  if ('statusCode' in payload && typeof payload.statusCode === 'number')
    result.statusCode = payload.statusCode
  if ('data' in payload)
    result.data = payload.data
  if ('header' in payload && payload.header && typeof payload.header === 'object')
    result.header = payload.header as UniCallbackResult['header']
  return result
}

// 钉钉小程序安卓端会把响应 header 返回为 [{ key: value }, ...]。
// 这里无副作用地合并为新对象，避免直接传入 AxiosHeaders 时触发迭代器异常。
export function normalizeUniHeaders(header: unknown): RawAxiosHeaders | undefined {
  if (Array.isArray(header)) {
    const merged: Record<string, unknown> = {}
    for (const item of header) {
      if (item && typeof item === 'object')
        Object.assign(merged, item)
    }
    return merged as RawAxiosHeaders
  }
  if (header && typeof header === 'object')
    return header as RawAxiosHeaders
  return undefined
}

// 与 axios 1.22 一致：负数超时（含 -Infinity）在发请求前直接按 ETIMEDOUT 拒绝。
export function createNegativeTimeoutError(config: AxiosRequestConfig): AxiosError | null {
  if (typeof config.timeout === 'number' && config.timeout < 0) {
    return new AxiosError(
      config.timeoutErrorMessage || `timeout of ${config.timeout}ms exceeded`,
      AxiosError.ETIMEDOUT,
      config as InternalAxiosRequestConfig,
    )
  }
  return null
}

// uni 各网络 API 的 fail 文案都以 `<api>:fail` 开头。
// 超时归类为 ETIMEDOUT，底层 abort 归类为 ECONNABORTED，其余同 API 的 fail 归为 ERR_NETWORK。
// 没有该前缀的错误保留原文。三个方法共用此处，避免各写一份字符串表。
export function toAxiosError(
  fail: UniCallbackResult,
  api: 'request' | 'downloadFile' | 'uploadFile',
  config: InternalAxiosRequestConfig,
  task: unknown,
): AxiosError {
  if (fail.errMsg === `${api}:fail timeout`)
    return new AxiosError(config.timeoutErrorMessage || fail.errMsg, AxiosError.ETIMEDOUT, config, task)
  if (fail.errMsg === `${api}:fail abort`)
    return new AxiosError(fail.errMsg, AxiosError.ECONNABORTED, config, task)
  if (fail.errMsg.startsWith(`${api}:fail`))
    return new AxiosError(fail.errMsg, AxiosError.ERR_NETWORK, config, task)
  return new AxiosError(fail.errMsg, undefined, config, task)
}

// shortcut: 白名单只覆盖已确认的 uni 请求选项。uni 新增字段要同步加入 UNI_OPTION_KEYS，
// 否则该字段不会透传。升级 uni 类型包时对照其 RequestOptions 增删。
// 三种 uni 网络 API 的公共参数。返回值交给 uni.request / uni.downloadFile / uni.uploadFile，
// 各方法再补自己独有的字段（data、file、formData 等）。
// 只取下方显式列出的字段。axios 的 config 有 adapter、transformRequest、transitional、
// signal 等 20 多个自有键，摊平后会全部过一遍原生 bridge。
export function resolveUniAppRequestOptions(config: AxiosRequestConfig): UniNetworkRequestWithoutCallback {
  const { headers, baseURL } = config

  // axios 把 header 值收窄为可能 undefined，new AxiosHeaders 要求确定值。
  // 用 new AxiosHeaders 而不是 AxiosHeaders.from，避免原地修改调用方的 config.headers。
  const requestHeaders = new AxiosHeaders(headers as RawAxiosHeaders).normalize(false)

  if (config.auth) {
    const username = config.auth.username || ''
    const password = config.auth.password || ''
    // 与 axios 1.22 的 resolveConfig 一致：用户名默认按原字节发送，兼容旧行为。
    // 只有开启 transitional.encodeBasicAuthUsername 才按 UTF-8 编码。密码始终按 UTF-8 编码。
    const encodeUsername = config.transitional?.encodeBasicAuthUsername === true
    const encodedUsername = encodeUsername
      ? encodeUTF8(username)
      : username
    const encodedPassword = password
      ? encodeUTF8(password)
      : ''
    try {
      requestHeaders.set(
        'Authorization',
        `Basic ${encodeBase64Latin1(`${encodedUsername}:${encodedPassword}`)}`,
      )
    }
    catch (error) {
      // 用户名超出 Latin-1 且未开启 encodeBasicAuthUsername 时，btoa 会抛错。
      // 包成 AxiosError，调用方才能按 error.code 分类。
      throw AxiosError.from(
        error as Error,
        AxiosError.ERR_BAD_OPTION_VALUE,
        config as InternalAxiosRequestConfig,
      )
    }
  }

  // 与 axios 的 resolveConfig 一致：allowAbsoluteUrls 为 false 时，
  // 绝对地址也拼到 baseURL 后面。
  const fullPath = buildFullPath(baseURL, config.url, config.allowAbsoluteUrls, config)

  return {
    // buildURL 对空地址返回 undefined。uni 缺少地址会拒绝请求，这里回退为空串。
    // uni.request 的 url 是必填字符串。undefined 只在上传/下载的宽松校验下合法。
    url: buildURL(fullPath, config.params, config.paramsSerializer) ?? '',
    // toJSON(true) 会把数组头值拼成 ', ' 分隔的字符串，兼容要求 header 为字符串的平台。
    header: requestHeaders.toJSON(true),
    // uni 只支持 text 与 arraybuffer 两种响应类型。其余 axios 取值退化为 text。
    responseType: config.responseType === 'arraybuffer'
      ? 'arraybuffer'
      : 'text',
    dataType: config.responseType,
    // uni-app 默认不设超时，等同无限等待。这里用 60s 作为默认值。
    // 0 的含义两个框架相反，见 resolveTimeout。
    timeout: resolveTimeout(config.timeout),
    // 以下为 uni 专有字段，按原样透传。用户的 uni 选项集中在这里。
    // 显式传入的 dataType 在此覆盖按 responseType 推导的值。
    ...pickUniOptions(config),
  }
}

// uni 专有的请求选项。用显式白名单，避免把 axios 自有字段带过 bridge。
// dataType 也在此列表：它决定 uni 是否对响应执行 JSON.parse。
const UNI_OPTION_KEYS = [
  'dataType',
  'enableHttp2',
  'enableQuic',
  'enableCache',
  'enableHttpDNS',
  'httpDNSServiceId',
  'httpDNSTimeout',
  'enableChunked',
  'enableCookie',
  'enableProfile',
  'cloudCache',
  'defer',
  'redirect',
  'withCredentials',
  'sslVerify',
  'firstIpv4',
  'forceCellularNetwork',
  'useHighPerformanceMode',
] as const

// axios: 0 = 不超时。uni: 0 = 立即超时（它直接 setTimeout(.., timeout)）。
// Infinity 和大于 32 位上限的值更糟：浏览器把定时器时长钳到 1ms，请求立刻超时。
// 这里用 32 位定时器上限（约 24.8 天）表示不超时。
const NO_TIMEOUT_MS = 2147483647

function resolveTimeout(timeout: number | undefined): number {
  if (timeout === undefined)
    return 60000
  if (timeout === 0 || timeout === Number.POSITIVE_INFINITY || timeout > NO_TIMEOUT_MS)
    return NO_TIMEOUT_MS
  return timeout
}

function pickUniOptions(config: AxiosRequestConfig): Record<string, unknown> {
  // 白名单按字符串键读取，不依赖 axios 的配置类型。
  const source = config as Record<string, unknown>
  const picked: Record<string, unknown> = {}
  for (const key of UNI_OPTION_KEYS) {
    const value = source[key]
    if (value !== undefined)
      picked[key] = value
  }
  return picked
}

// uni-app 上传与下载的进度字段不同。两者可能先后出现在同一回调里。
interface UniProgressResult {
  progress?: number
  totalBytesSent?: number
  totalBytesExpectedToSend?: number
  totalBytesWritten?: number
  totalBytesExpectedToWrite?: number
}

// 任务对象不一定提供 onHeadersReceived：H5 和 App 端的上传、下载任务会提供抛
// "Method not implemented." 的存根函数，其他平台也可能缺失。
// 方法内部会读 this，必须绑定到任务对象上调用。
export function subscribeHeaders(task: unknown, handler: unknown): void {
  if (typeof handler !== 'function')
    return
  if (task && typeof task === 'object' && 'onHeadersReceived' in task && typeof task.onHeadersReceived === 'function') {
    try {
      (task.onHeadersReceived as (callback: unknown) => void).call(task, handler)
    }
    catch (error) {
      if (error instanceof Error && /not implemented/i.test(error.message))
        return
      throw error
    }
  }
}

// 把 uni-app 的 onProgressUpdate 回调适配为 axios 的 AxiosProgressEvent。
// 事件格式与浏览器端 XHR/fetch 一致。
// 实现参考 axios XHR adapter：
// https://github.com/axios/axios/blob/7d45ab2e2ad6e59f5475e39afd4b286b1f393fc0/lib/adapters/xhr.js#L17-L44
export function progressEventReducer(
  listener: (progressEvent: AxiosProgressEvent) => void,
  isDownload?: boolean,
) {
  let bytesNotified = 0
  const _speedometer = speedometer(50, 250)

  return (result: UniProgressResult) => {
    // 优先使用调用方显式传入的方向；省略时按字段名猜测以兼容直接调用。
    const download = isDownload ?? (result.totalBytesWritten !== undefined)
    const rawLoaded = (download ? result.totalBytesWritten : result.totalBytesSent) ?? 0
    const rawTotal = download
      ? result.totalBytesExpectedToWrite
      : result.totalBytesExpectedToSend
    const total = typeof rawTotal === 'number' && rawTotal > 0
      ? rawTotal
      : undefined
    const loaded = Math.max(0, total !== undefined
      ? Math.min(rawLoaded, total)
      : rawLoaded)
    const progressBytes = Math.max(0, loaded - bytesNotified)
    const rate = _speedometer(progressBytes)

    bytesNotified = Math.max(bytesNotified, loaded)

    const data: AxiosProgressEvent = {
      loaded,
      total,
      progress: total
        ? loaded / total
        : undefined,
      bytes: progressBytes,
      rate: rate || undefined,
      estimated: rate && total
        ? (total - loaded) / rate
        : undefined,
      event: result,
      lengthComputable: total !== undefined,
    }
    data[download ? 'download' : 'upload'] = true
    listener(data)
  }
}
