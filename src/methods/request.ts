import type { AxiosResponse, InternalAxiosRequestConfig } from 'axios'
import type { Method, UniNetworkRequestWithoutCallback } from '../types'

import { AxiosError, AxiosHeaders } from 'axios'
// @ts-expect-error ignore
import settle from 'axios/unsafe/core/settle.js'
import {
  createNegativeTimeoutError,
  normalizeUniHeaders,
  readUniResult,
  resolveUniAppRequestOptions,
  subscribeHeaders,
  toAxiosError,
} from '../utils'

import OnCanceled from './onCanceled'

type UniRequestTask = UniNamespace.RequestTask

const uniAppRequest: Method = (config) => {
  // uni.request 只原样发送 string 和 ArrayBuffer。其他类型走 data.toString()。
  // FormData 会变成空请求体。Blob 会变成 "[object Blob]"。
  // 小程序没有全局 FormData，postForm 使用 config.env.FormData，因此需要一并拦截。
  const { data } = config
  const bodyTag = data && typeof data === 'object'
    ? Object.prototype.toString.call(data)
    : ''
  const unsupportedBody = (typeof FormData !== 'undefined' && data instanceof FormData)
    || (typeof Blob !== 'undefined' && data instanceof Blob)
    || (typeof config.env?.FormData === 'function' && data instanceof config.env.FormData)
    || bodyTag === '[object FormData]'
    || bodyTag === '[object Blob]'
  if (unsupportedBody) {
    return Promise.reject(new AxiosError(
      'uni.request cannot send FormData or Blob; use axios.upload() instead',
      AxiosError.ERR_NOT_SUPPORT,
      config as InternalAxiosRequestConfig,
    ))
  }

  const timeoutError = createNegativeTimeoutError(config)
  if (timeoutError)
    return Promise.reject(timeoutError)

  return new Promise((resolve, reject) => {
    const requestOptions = resolveUniAppRequestOptions(config)
    const responseConfig = config as InternalAxiosRequestConfig

    const onCanceled = new OnCanceled(config)
    // 先声明 settled 和 task，防止同步 fail 或 complete 回调触发 TDZ 错误。
    let settled = false
    let task: UniRequestTask | undefined
    task = uni.request({
      ...requestOptions,
      // uni 只接受大写 HTTP 方法名。download 和 upload 不走此分支。
      method: config.method?.toUpperCase() as UniNetworkRequestWithoutCallback['method'],
      data,
      success(result) {
        if (settled)
          return
        settled = true

        const headers = new AxiosHeaders(normalizeUniHeaders(result.header))
        const response: AxiosResponse = {
          config: responseConfig,
          data: result.data,
          headers,
          status: result.statusCode,
          statusText: readUniResult(result).errMsg || 'OK',
          request: task,
          cookies: result.cookies,
        }
        settle(resolve, reject, response)
      },
      fail(error) {
        if (settled)
          return
        settled = true

        // 将 uni-app fail 回调的 errMsg 映射为 axios 错误码。
        const failResult = readUniResult(error)
        const { errMsg } = failResult

        // 部分 uni-app 运行时通过 fail 回调上报 HTTP 错误状态。
        // 当 statusCode 存在时构造 response 并交给 settle，使 validateStatus 行为与成功路径一致。
        if (errMsg === 'request:fail http status error' && failResult.statusCode !== undefined) {
          settle(resolve, reject, {
            config: responseConfig,
            data: failResult.data,
            headers: new AxiosHeaders(normalizeUniHeaders(failResult.header)),
            status: failResult.statusCode,
            statusText: errMsg,
            request: task,
          })
        }
        else {
          // 未知 fail 不构造 error.response。axios 仅在收到服务端响应时设置 error.response。
          reject(toAxiosError(failResult, 'request', responseConfig, task))
        }
      },
      complete() {
        onCanceled.unsubscribeAll()
        task = undefined
      },
    })

    if (settled)
      return

    subscribeHeaders(task, config.onHeadersReceived)

    onCanceled.subscribe(task, reject, () => {
      settled = true
    })
  })
}

export default uniAppRequest
