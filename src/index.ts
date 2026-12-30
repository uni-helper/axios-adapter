import type { AxiosAdapter, AxiosRequestConfig } from 'axios'
import type { UserOptions } from './types'
import { Axios, mergeConfig } from 'axios'
import { getUniAppMethod } from './methods'

export * from './globalExtensions'
export type { Options, UserOptions } from './types'

// 在 Axios.prototype 上挂载 upload 和 download。
// 模块加载时只执行一次。放在工厂函数中会在每次 axios.create 时重复修改原型。
// 使用带前缀的顶层名称，避免小程序共享词法作用域发生标识符冲突。
function mountUploadDownload(): void {
  Axios.prototype.download = function (url, config) {
    return this.request(
      mergeConfig(config || {}, {
        method: 'download',
        url,
      }),
    )
  }
  Axios.prototype.upload = function (url, data, config) {
    return this.request(
      mergeConfig(config || {}, {
        method: 'upload',
        url,
        data,
      }),
    )
  }
}

mountUploadDownload()

// 创建适配器函数。options 当前为空，仅保留以维持公开签名稳定。
// 所有生效配置均从请求的 config 读取。
export function createUniAppAxiosAdapter(_userOptions: UserOptions = {}): AxiosAdapter {
  return (config: AxiosRequestConfig) => getUniAppMethod(config)(config)
}
