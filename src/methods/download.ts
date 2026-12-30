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
    // 先声明 settled 和 task，防止同步 fail 或 complete 回调触发 TDZ 错误。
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
          // uni.downloadFile 返回临时文件路径。微信小程序传入 filePath 时返回 result.filePath。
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

    // 将 onProgressUpdate 转换为 AxiosProgressEvent。
    // 同步失败时 task 可能为 undefined，注册前先检查函数存在。
    if (typeof config.onDownloadProgress === 'function' && typeof task?.onProgressUpdate === 'function')
      task.onProgressUpdate(progressEventReducer(config.onDownloadProgress, true))

    subscribeHeaders(task, config.onHeadersReceived)

    onCanceled.subscribe(task, reject, () => {
      settled = true
    })
  })
}

export default uniAppDownload
