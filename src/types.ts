import type { AxiosPromise, AxiosRequestConfig } from 'axios'

// 适配器选项。当前为空，仅保留以维持公开签名稳定。
export interface Options {}

export interface UserOptions extends Partial<Options> {}

export type Method = (config: AxiosRequestConfig) => AxiosPromise

// 三个 uni 网络 API 的公共参数类型。
// 类型派生自 uni.request 的参数类型，随安装的 uni 类型包同步更新。
// 上传和下载专用字段由各自方法补充。
export type UniNetworkRequestWithoutCallback = Omit<
  Parameters<Uni['request']>[0],
  'success' | 'fail' | 'complete'
>
