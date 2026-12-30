import type { AxiosResponse, InternalAxiosRequestConfig } from 'axios'
import type { Method } from '../types'

// @ts-expect-error ignore
import settle from 'axios/unsafe/core/settle.js'
import {
  createNegativeTimeoutError,
  progressEventReducer,
  readUniResult,
  resolveUniAppRequestOptions,
  subscribeHeaders,
  toAxiosError,
} from '../utils'

import OnCanceled from './onCanceled'

type UniDownloadTask = UniNamespace.DownloadTask

const uniAppDownload: Method = (config) => {
  const timeoutError = createNegativeTimeoutError(config)
  if (timeoutError)
    return Promise.reject(timeoutError)

  return new Promise((resolve, reject) => {
    const requestOptions = resolveUniAppRequestOptions(config)
    const responseConfig = config as InternalAxiosRequestConfig

    const onCanceled = new OnCanceled(config)
    // 先声明 settled 与 task，避免 uni.downloadFile 同步触发 fail/complete 时遇到 TDZ 或漏清理。
    let settled = false
    let task: UniDownloadTask | undefined
    task = uni.downloadFile({
      ...requestOptions,
      filePath: config.filePath ?? undefined,
      success(result) {
        if (settled)
          return
        settled = true

        const response: AxiosResponse = {
          config: responseConfig,
          // uni.downloadFile 返回临时文件路径；微信小程序传入 filePath 时只返回 filePath。
          data: result.tempFilePath || (result as { filePath?: string }).filePath,
          headers: {},
          status: result.statusCode,
          statusText: readUniResult(result).errMsg || 'OK',
          request: task,
        }
        settle(resolve, reject, response)
      },
      fail(error) {
        if (settled)
          return
        settled = true

        reject(toAxiosError(readUniResult(error), 'downloadFile', responseConfig, task))
      },
      complete() {
        onCanceled.unsubscribeAll()
        task = undefined
      },
    })

    if (settled)
      return

    // uni-app 用 onProgressUpdate，浏览器用 ProgressEvent。这里通过 reducer 适配。
    // 任务对象不一定提供进度回调（同步失败时可能返回 undefined），先检查再注册。
    if (typeof config.onDownloadProgress === 'function' && typeof task?.onProgressUpdate === 'function')
      task.onProgressUpdate(progressEventReducer(config.onDownloadProgress, true))

    subscribeHeaders(task, config.onHeadersReceived)

    onCanceled.subscribe(task, reject, () => {
      settled = true
    })
  })
}

export default uniAppDownload
