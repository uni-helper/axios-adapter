import type { AxiosPromise, AxiosRequestConfig } from 'axios'

// 预留的适配器选项。当前没有字段，保留类型只为公开签名稳定。
export interface Options {}

export interface UserOptions extends Partial<Options> {}

export type Method = (config: AxiosRequestConfig) => AxiosPromise

// 三种 uni 网络 API 的公共参数：url、header、超时等。
// 取 `uni.request` 的实参类型，uni-app 与 uni-app x 都适用；
// 上传/下载各自的 file、formData 等字段由对应方法补上。
export type UniNetworkRequestWithoutCallback = Omit<
  Parameters<Uni['request']>[0],
  'success' | 'fail' | 'complete'
>
