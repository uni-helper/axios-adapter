import type { AxiosResponse, InternalAxiosRequestConfig } from 'axios'
import type { Method, UniNetworkRequestWithoutCallback } from '../types'

import { AxiosError, AxiosHeaders } from 'axios'
// @ts-expect-error ignore
import settle from 'axios/unsafe/core/settle'
import { readUniResult, resolveUniAppRequestOptions, subscribeHeaders, toAxiosError } from '../utils'

import OnCanceled from './onCanceled'

type UniRequestTask = ReturnType<Uni['request']>

const uniAppRequest: Method = (config) => {
  // uni.request 只把 string 和 ArrayBuffer 原样发出，其余走 data.toString()。
  // FormData 会变成空 body，Blob 会变成 "[object Blob]"，二进制内容全部丢失。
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
    // task 设为 null 表示请求已被取消或已完成，后续回调不再处理
    let task: UniRequestTask | null = uni.request({
      ...requestOptions,
      // uni 只认大写 HTTP 方法；download/upload 是自定义方法名，不走这里
      method: config.method?.toUpperCase() as UniNetworkRequestWithoutCallback['method'],
      data,
      success(result) {
        if (!task)
          return

        // 钉钉小程序安卓端返回的 header 为 [{key: value}, ...] 数组格式，需合并为对象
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

        // uni-app 的 fail 回调通过 errMsg 区分错误类型，将其映射为 axios 标准错误码
        const failResult = readUniResult(error)
        const { errMsg } = failResult

        // uni-app 把 HTTP 错误状态也走 fail 回调：该回调没有成功响应，这里补出
        // response 交给 settle，消息、错误码和 validateStatus 行为与成功路径一致。
        // 具体哪些运行时、哪些 payload 会走这个分支未核实，所以只在 statusCode 存在时接管，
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
          // 未知的 fail 不伪造 error.response：axios 只在服务端真的响应过时才提供它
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
