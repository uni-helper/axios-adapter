import type { AxiosResponse, InternalAxiosRequestConfig } from 'axios'
import type { Method } from '../types'

import { AxiosHeaders } from 'axios'
// @ts-expect-error ignore
import settle from 'axios/unsafe/core/settle'
import { progressEventReducer, readUniResult, resolveUniAppRequestOptions, subscribeHeaders, toAxiosError } from '../utils'

import OnCanceled from './onCanceled'

type UniDownloadTask = ReturnType<Uni['downloadFile']>

const uniAppDownload: Method = (config) => {
  return new Promise((resolve, reject) => {
    const requestOptions = resolveUniAppRequestOptions(config)
    const responseConfig = config as InternalAxiosRequestConfig
    responseConfig.headers = new AxiosHeaders(requestOptions.header)

    const onCanceled = new OnCanceled(config)
    // task 设为 null 表示请求已被取消或已完成，后续回调不再处理
    let task: UniDownloadTask | null = uni.downloadFile({
      ...requestOptions,
      success(result) {
        if (!task)
          return

        const response: AxiosResponse = {
          config: responseConfig,
          // uni.downloadFile 返回临时文件路径，而非文件内容
          data: result.tempFilePath,
          headers: {},
          status: result.statusCode,
          statusText: readUniResult(result).errMsg || 'OK',
          request: task,
        }
        settle(resolve, reject, response)
        task = null
      },
      fail(error) {
        if (!task)
          return

        reject(toAxiosError(readUniResult(error), 'downloadFile', responseConfig, task))
        task = null
      },
      complete() {
        onCanceled.unsubscribeAll()
      },
    })

    // uni-app 用 onProgressUpdate 而非浏览器的 ProgressEvent，需通过 reducer 适配。
    // uni-app x 的 DownloadTask 没有这两个回调，只有 abort。
    if (typeof config.onDownloadProgress === 'function' && typeof task.onProgressUpdate === 'function')
      task.onProgressUpdate(progressEventReducer(config.onDownloadProgress))

    subscribeHeaders(task, config.onHeadersReceived)

    onCanceled.subscribe(task, reject)
  })
}

export default uniAppDownload
