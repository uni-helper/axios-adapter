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

// 小程序运行时没有全局 btoa。
// 存在 btoa 时使用原生实现。缺失时使用纯 JS Latin-1 编码。
// 字符超出 Latin-1 范围时抛出错误，由调用方包装为 ERR_BAD_OPTION_VALUE。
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

// 将 UTF-8 字符串转换为 btoa 接受的 Latin-1 字节串。
// 实现与 axios 的 encodeUTF8 相同，替代已废弃的 unescape(encodeURIComponent(...))。
function encodeUTF8(str: string): string {
  return encodeURIComponent(str).replace(
    /%([0-9A-F]{2})/gi,
    (_match, hex: string) => String.fromCharCode(Number.parseInt(hex, 16)),
  )
}

// uni 的 success 和 fail 回调只保证提供 errMsg。
// 部分平台还会提供 statusCode、data 和 header。
// 按 unknown 逐字段读取，不要整体断言为 any。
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

// 钉钉小程序安卓端以数组 [{ key: value }, ...] 形式返回响应 header。
// 合并为新对象，不修改原数组。直接传入 AxiosHeaders 会触发迭代器异常。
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

// 与 axios 1.22 一致：负数超时（含 -Infinity）在发送请求前以 ETIMEDOUT 拒绝。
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

// uni 网络 API 的 fail 文案以 `<api>:fail` 开头。
// 超时映射为 ETIMEDOUT。底层 abort 映射为 ECONNABORTED。其他同前缀失败映射为 ERR_NETWORK。
// 没有该前缀的错误保留原始文案。三个方法共用此函数。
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

// 白名单只包含已确认的 uni 请求选项。升级 uni 类型包时同步核对 UNI_OPTION_KEYS。
// 此函数生成 uni.request、uni.downloadFile 和 uni.uploadFile 的公共参数。
// 各方法自行补充专用字段（data、file、formData 等）。
// axios config 包含 adapter、transformRequest、signal 等 20 多个自有键。
// 显式选取字段可避免这些自有键通过原生 bridge。
export function resolveUniAppRequestOptions(config: AxiosRequestConfig): UniNetworkRequestWithoutCallback {
  const { headers, baseURL } = config

  // axios 将 header 值类型定义为可能包含 undefined。
  // 使用 new AxiosHeaders 创建副本，避免修改调用方的 config.headers。
  const requestHeaders = new AxiosHeaders(headers as RawAxiosHeaders).normalize(false)

  if (config.auth) {
    const username = config.auth.username || ''
    const password = config.auth.password || ''
    // 与 axios 1.22 resolveConfig 一致：用户名默认按原始字节发送。
    // 开启 transitional.encodeBasicAuthUsername 后才按 UTF-8 编码用户名。
    // 密码始终按 UTF-8 编码。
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
      // 用户名超出 Latin-1 且未开启 encodeBasicAuthUsername 时，编码函数抛出错误。
      // 包装为 AxiosError，便于调用方按 error.code 分类。
      throw AxiosError.from(
        error as Error,
        AxiosError.ERR_BAD_OPTION_VALUE,
        config as InternalAxiosRequestConfig,
      )
    }
  }

  // 与 axios resolveConfig 一致：allowAbsoluteUrls 为 false 时，将绝对地址拼接到 baseURL 后。
  const fullPath = buildFullPath(baseURL, config.url, config.allowAbsoluteUrls, config)

  return {
    // buildURL 对空地址返回 undefined。uni.request 要求 url 为字符串，故回退为空串。
    url: buildURL(fullPath, config.params, config.paramsSerializer) ?? '',
    // toJSON(true) 将数组头值拼接为 ', ' 分隔的字符串，兼容要求 header 值为字符串的平台。
    header: requestHeaders.toJSON(true),
    // uni 只支持 text 和 arraybuffer 响应类型。其他取值映射为 text。
    responseType: config.responseType === 'arraybuffer'
      ? 'arraybuffer'
      : 'text',
    dataType: config.responseType,
    // axios.defaults.timeout 为 0。resolveTimeout 将 0、Infinity 和溢出值映射为 NO_TIMEOUT_MS。
    // 仅当 timeout 为 undefined 时使用 60000 ms 回退值。
    timeout: resolveTimeout(config.timeout),
    // 透传 uni 专有字段。显式传入的 dataType 覆盖由 responseType 推导的值。
    ...pickUniOptions(config),
  }
}

// uni 专有请求选项白名单。使用显式白名单可避免 axios 自有字段通过原生 bridge。
// dataType 控制 uni 是否对响应执行 JSON.parse。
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

// axios 中 0 表示不超时。uni 中 0 表示立即超时（底层直接调用 setTimeout）。
// Infinity 和大于 32 位上限的值会被浏览器钳位为 1 ms。
// 使用 32 位有符号定时器上限（约 24.8 天）表示不超时。
const NO_TIMEOUT_MS = 2147483647

function resolveTimeout(timeout: number | undefined): number {
  if (timeout === undefined)
    return 60000
  if (timeout === 0 || timeout === Number.POSITIVE_INFINITY || timeout > NO_TIMEOUT_MS)
    return NO_TIMEOUT_MS
  return timeout
}

function pickUniOptions(config: AxiosRequestConfig): Record<string, unknown> {
  // 按字符串键读取白名单字段，不依赖 axios 的配置类型。
  const source = config as Record<string, unknown>
  const picked: Record<string, unknown> = {}
  for (const key of UNI_OPTION_KEYS) {
    const value = source[key]
    if (value !== undefined)
      picked[key] = value
  }
  return picked
}

// uni-app 上传与下载使用不同的进度字段名。同一回调对象可能在不同阶段提供不同字段。
interface UniProgressResult {
  progress?: number
  totalBytesSent?: number
  totalBytesExpectedToSend?: number
  totalBytesWritten?: number
  totalBytesExpectedToWrite?: number
}

// H5 和 App 端的上传、下载任务提供的 onHeadersReceived 存根会抛出 "Method not implemented."。
// 其他平台可能缺少该方法。方法内部依赖 this，必须绑定 task 调用。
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

// 将 uni-app onProgressUpdate 回调转换为 axios AxiosProgressEvent。
// 事件格式与浏览器 XHR/fetch 适配器一致。
// 参考：https://github.com/axios/axios/blob/7d45ab2e2ad6e59f5475e39afd4b286b1f393fc0/lib/adapters/xhr.js#L17-L44
export function progressEventReducer(
  listener: (progressEvent: AxiosProgressEvent) => void,
  isDownload?: boolean,
) {
  let bytesNotified = 0
  const _speedometer = speedometer(50, 250)

  return (result: UniProgressResult) => {
    // 优先使用显式传入的 isDownload。省略时按字段名推断方向。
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
