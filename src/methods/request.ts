import type { AxiosResponse, InternalAxiosRequestConfig } from 'axios'
import type { Method, UniNetworkRequestWithoutCallback } from '../types'

import { AxiosError, AxiosHeaders } from 'axios'
// @ts-expect-error ignore
import settle from 'axios/unsafe/core/settle'
import { readUniResult, resolveUniAppRequestOptions, subscribeHeaders, toAxiosError } from '../utils'

import OnCanceled from './onCanceled'

type UniRequestTask = UniNamespace.RequestTask

const uniAppRequest: Method = (config) => {
  // uni.request 只原样发送 string 与 ArrayBuffer，其余走 data.toString()。
  // FormData 会变成空 body。Blob 会变成 "[object Blob]"，二进制内容全部丢失。
  // 上传请改用 axios.upload()，它走 uni.uploadFile。
  const { data } = config
  const unsupportedBody = (typeof FormData !== 'undefined' && data instanceof FormData)
    || (typeof Blob !== 'undefined' && data instanceof Blob)
  if (unsupportedBody) {
    return Promise.reject(new AxiosError(
      'uni.request cannot send FormData or Blob; use axios.upload() instead',
      AxiosError.ERR_NOT_SUPPORT,
      config as InternalAxiosRequestConfig,
    ))
  }

  return new Promise((resolve, reject) => {
    const requestOptions = resolveUniAppRequestOptions(config)
    const responseConfig = config as InternalAxiosRequestConfig
    responseConfig.headers = new AxiosHeaders(requestOptions.header)

    const onCanceled = new OnCanceled(config)
    // task 为 null 表示请求已取消或已完成。后续回调不再处理。
    let task: UniRequestTask | null = uni.request({
      ...requestOptions,
      // uni 只认大写 HTTP 方法。download/upload 是自定义方法名，不走这里。
      method: config.method?.toUpperCase() as UniNetworkRequestWithoutCallback['method'],
      data,
      success(result) {
        if (!task)
          return

        // 钉钉小程序安卓端把 header 返回为 [{ key: value }, ...]。这里合并为对象。
        if (Array.isArray(result.header)) {
          const dingHeader = {}
          result.header.forEach(h => Object.assign(dingHeader, h))
          result.header = dingHeader
        }

        const headers = new AxiosHeaders(result.header)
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
        task = null
      },
      fail(error) {
        if (!task)
          return

        // uni-app 的 fail 回调用 errMsg 区分错误类型。这里映射为 axios 标准错误码。
        const failResult = readUniResult(error)
        const { errMsg } = failResult

        // uni-app 把 HTTP 错误状态也走 fail 回调。该回调没有成功响应，这里补出 response
        // 交给 settle。消息、错误码与 validateStatus 的行为因此和成功路径一致。
        // 哪些运行时、哪些 payload 会走这个分支尚未核实。只在 statusCode 存在时接管，
        // 否则交给下面的常规分支。
        if (errMsg === 'request:fail http status error' && failResult.statusCode !== undefined) {
          settle(resolve, reject, {
            config: responseConfig,
            data: failResult.data,
            headers: new AxiosHeaders(failResult.header),
            status: failResult.statusCode,
            statusText: errMsg,
            request: task,
          })
        }
        else {
          // 未知的 fail 不伪造 error.response。axios 只在服务端真的响应过时才提供它。
          reject(toAxiosError(failResult, 'request', responseConfig, task))
        }
        task = null
      },
      complete() {
        onCanceled.unsubscribeAll()
      },
    })

    subscribeHeaders(task, config.onHeadersReceived)

    onCanceled.subscribe(task, reject)
  })
}

export default uniAppRequest
