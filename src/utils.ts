import type { AxiosProgressEvent, AxiosRequestConfig, InternalAxiosRequestConfig, RawAxiosHeaders } from 'axios'

import type { UniNetworkRequestWithoutCallback } from './types'

import { AxiosError, AxiosHeaders } from 'axios'

// @ts-expect-error ignore
import buildFullPath from 'axios/unsafe/core/buildFullPath'
// @ts-expect-error ignore
import buildURL from 'axios/unsafe/helpers/buildURL'
// @ts-expect-error ignore
import speedometer from 'axios/unsafe/helpers/speedometer'

// 把 UTF-8 字符串转成 btoa 可接受的 Latin-1 字节串。
// 与 axios 的 encodeUTF8 一致，替代已废弃的 unescape(encodeURIComponent(...)) 写法。
function encodeUTF8(str: string): string {
  // uni-app x 的全局声明把 encodeURIComponent 放宽成可返回 null，这里按规范兜底
  const encoded = encodeURIComponent(str) ?? ''
  return encoded.replace(
    /%([0-9A-F]{2})/gi,
    (_match, hex: string) => String.fromCharCode(Number.parseInt(hex, 16)),
  )
}

// uni 的 success/fail 回调整体只声明 errMsg，个别平台/runtime 还会附带
// statusCode、data、header。按 unknown 逐字段读取，避免整体断言成 any。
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

// uni 各网络 API 的 fail 文案都以 `<api>:fail` 开头。超时单独归类，
// 其余同 API 的 fail 都算网络错误；没有该前缀的未知错误保留原始信息。
// 三个 method 共用这一处，避免各写一份字符串表后逐渐分叉。
export function toAxiosError(
  fail: UniCallbackResult,
  api: 'request' | 'downloadFile' | 'uploadFile',
  config: InternalAxiosRequestConfig,
  task: unknown,
): AxiosError {
  if (fail.errMsg === `${api}:fail timeout`)
    return new AxiosError(fail.errMsg, AxiosError.ETIMEDOUT, config, task)
  if (fail.errMsg.startsWith(`${api}:fail`))
    return new AxiosError(fail.errMsg, AxiosError.ERR_NETWORK, config, task)
  return new AxiosError(fail.errMsg, undefined, config, task)
}

// shortcut: 白名单只覆盖已确认的 uni 请求选项；uni 新增字段需同步加入 UNI_OPTION_KEYS，
// 否则该选项不会透传。升级 uni-app 时对照其 RequestOptions 增删。
// 三种 uni 网络 API 的公共参数。返回值交给 uni.request / uni.downloadFile /
// uni.uploadFile，各方法再补自己独有的字段（data、file、formData 等）。
// 只取下方显式列出的字段：axios 的 config 含 adapter、transformRequest、
// transitional、signal 等 20 多个自有键，摊平后会全部过一遍原生 bridge。
export function resolveUniAppRequestOptions(config: AxiosRequestConfig): UniNetworkRequestWithoutCallback {
  const { headers, baseURL } = config

  // axios 把 header 值收窄为可能 undefined，AxiosHeaders.from 要求确定值。
  // 运行时两者等价：from 会跳过 undefined，故这里只做类型收窄。
  const requestHeaders = AxiosHeaders.from(headers as RawAxiosHeaders).normalize(false)

  if (config.auth) {
    const username = config.auth.username || ''
    const password = config.auth.password || ''
    // 与 axios 1.22 的 resolveConfig 一致：用户名默认按原字节发送（兼容旧行为），
    // 只有开启 transitional.encodeBasicAuthUsername 才按 UTF-8 编码；密码始终 UTF-8。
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
        `Basic ${btoa(`${encodedUsername}:${encodedPassword}`)}`,
      )
    }
    catch (error) {
      // 用户名超出 Latin-1 且未开启 transitional.encodeBasicAuthUsername 时 btoa 会抛错，
      // 与 axios 一样包装成 AxiosError，调用方才能按 error.code 分类
      throw AxiosError.from(
        error as Error,
        AxiosError.ERR_BAD_OPTION_VALUE,
        config as InternalAxiosRequestConfig,
      )
    }
  }

  // 与 axios 自己的 resolveConfig 一致：allowAbsoluteUrls === false 时
  // 即使 url 是绝对地址也拼到 baseURL 后面
  const fullPath = buildFullPath(baseURL, config.url, config.allowAbsoluteUrls, config)

  return {
    // buildURL 对空地址返回 undefined，uni 在缺少地址时会拒绝，故回退为空串。
    // uni.request 的 url 是必填字符串，undefined 只在上传/下载的宽松校验下才合法。
    url: buildURL(fullPath, config.params, config.paramsSerializer) ?? '',
    header: requestHeaders.toJSON(),
    // uni 只支持 text / arraybuffer 两种响应类型；其余 axios 取值退化为 text
    responseType: config.responseType === 'arraybuffer'
      ? 'arraybuffer'
      : 'text',
    dataType: config.responseType,
    // uni-app 默认无超时（等同于无限等待），这里设 60s 作为合理默认值。
    // 0 的含义两个框架相反，见 resolveTimeout。
    timeout: resolveTimeout(config.timeout),
    // 以下为 uni 专有字段，按原样透传；用户的 uni 选项集中在这里。
    ...pickUniOptions(config),
  }
}

// uni 专有的请求选项。列出显式白名单，避免把 axios 自有字段带过 bridge。
const UNI_OPTION_KEYS = [
  'enableHttp2',
  'enableQuic',
  'enableCache',
  'enableHttpDNS',
  'httpDNSServiceId',
  'enableChunked',
  'enableCookie',
  'cloudCache',
  'defer',
  'withCredentials',
  'sslVerify',
  'firstIpv4',
  'forceCellularNetwork',
] as const

// axios: 0 = 不超时；uni: 0 = 立即超时（它直接 setTimeout(.., timeout)）。
// 传 Infinity 更糟：浏览器把定时器时长钳到 1ms，请求会立刻超时。
// 因此用 32 位定时器上限（约 24.8 天）表达「不超时」。
const NO_TIMEOUT_MS = 2147483647

function resolveTimeout(timeout: number | undefined): number {
  if (timeout === undefined)
    return 60000
  return timeout === 0
    ? NO_TIMEOUT_MS
    : timeout
}

function pickUniOptions(config: AxiosRequestConfig): Record<string, unknown> {
  // uni-app 与 uni-app x 的 RequestOptions 字段并不一致（例如 x 没有 enableQuic、
  // sslVerify），白名单是两边的并集，故按字符串键读取。
  const source = config as Record<string, unknown>
  const picked: Record<string, unknown> = {}
  for (const key of UNI_OPTION_KEYS) {
    const value = source[key]
    if (value !== undefined)
      picked[key] = value
  }
  return picked
}

// uni-app 上传进度字段与下载进度字段不同，两者先后都可能出现在同一回调里。
interface UniProgressResult {
  progress?: number
  totalBytesSent?: number
  totalBytesExpectedToSend?: number
  totalBytesWritten?: number
  totalBytesExpectedToWrite?: number
}

// uni-app 的任务对象提供 onHeadersReceived，uni-app x 只提供 abort。
// 方法内部会读 this，必须绑定到任务对象上调用。
export function subscribeHeaders(task: unknown, handler: unknown): void {
  if (typeof handler !== 'function')
    return
  if (task && typeof task === 'object' && 'onHeadersReceived' in task && typeof task.onHeadersReceived === 'function')
    (task.onHeadersReceived as (callback: unknown) => void).call(task, handler)
}

// 将 uni-app 的 onProgressUpdate 回调适配为 axios 的 AxiosProgressEvent 格式，
// 保持与浏览器端 XHR/fetch 进度事件一致的 API 体验。
// 实现参考 axios XHR adapter 的进度处理逻辑：
// https://github.com/axios/axios/blob/7d45ab2e2ad6e59f5475e39afd4b286b1f393fc0/lib/adapters/xhr.js#L17-L44
export function progressEventReducer(listener: (progressEvent: AxiosProgressEvent) => void) {
  let bytesNotified = 0
  const _speedometer = speedometer(50, 250)

  return (result: UniProgressResult) => {
    // uni-app 上传进度的字段是 totalBytesSent/totalBytesExpectedToSend，
    // 下载进度是 totalBytesWritten/totalBytesExpectedToWrite，按字段名区分方向
    const isDownload = result.totalBytesWritten !== undefined
    const loaded = (isDownload ? result.totalBytesWritten : result.totalBytesSent) ?? 0
    const total = (isDownload
      ? result.totalBytesExpectedToWrite
      : result.totalBytesExpectedToSend) ?? 0
    const progressBytes = loaded - bytesNotified
    const rate = _speedometer(progressBytes)
    const inRange = loaded <= total

    bytesNotified = loaded

    const data: AxiosProgressEvent = {
      loaded,
      total,
      progress: total
        ? loaded / total
        : undefined,
      bytes: progressBytes,
      rate: rate || undefined,
      estimated: rate && total && inRange
        ? (total - loaded) / rate
        : undefined,
      event: result,
      lengthComputable: true,
    }
    data[isDownload ? 'download' : 'upload'] = true
    listener(data)
  }
}
