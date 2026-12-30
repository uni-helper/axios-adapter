import type { AxiosAdapter, AxiosRequestConfig } from 'axios'
import type { UserOptions } from './types'
import { Axios, mergeConfig } from 'axios'
import { getUniAppMethod } from './methods'

export * from './globalExtensions'
export type { Options, UserOptions } from './types'

// 在 Axios 原型上挂载 upload/download，所有 axios 实例都能调用
// axios.upload() 与 axios.download()。这是模块级副作用，只执行一次。
// 放在工厂里会在每次 axios.create({ adapter }) 时重复写原型。
// 小程序运行时把打包结果放在同一词法作用域，故用 uniApp 前缀命名。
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

// 创建适配器实例。options 当前没有字段。保留入参只为公开签名稳定。
// 真正生效的配置都在请求 config 上。
export function createUniAppAxiosAdapter(_userOptions: UserOptions = {}): AxiosAdapter {
  return (config: AxiosRequestConfig) => getUniAppMethod(config)(config)
}
