import type { AxiosRequestConfig } from 'axios'
import type { Method } from '../types'
import uniAppDownload from './download'
import uniAppRequest from './request'
import uniAppUpload from './upload'

// 根据 config.method 选择对应的 uni-app 网络 API 实现。
// 'download' 映射到 uni.downloadFile，'upload' 映射到 uni.uploadFile。
// 模块顶层名称统一使用 uniApp 前缀，避免小程序共享词法作用域发生标识符冲突。
export function getUniAppMethod(config: AxiosRequestConfig): Method {
  switch (config.method?.toLowerCase()) {
    case 'download':
      return uniAppDownload
    case 'upload':
      return uniAppUpload
    default:
      return uniAppRequest
  }
}
