// 将 uni-app 请求参数并入 AxiosRequestConfig。
// 类型派生自 uni 类型包，不重复维护字段列表。
// 排除 success、fail、complete、header 以及与 axios 冲突的键，避免 TS2430 报错。
type UniRequestOptions = Omit<
  Parameters<Uni['request']>[0],
  'url' | 'data' | 'method' | 'timeout' | 'responseType' | 'withCredentials' | 'success' | 'fail' | 'complete' | 'header'
>

// onHeadersReceived 位于 RequestTask 上，从其首个参数提取回调类型。
type UniRequestHeadersListener = Parameters<UniNamespace.RequestTask['onHeadersReceived']>[0]

// 派生上传和下载专用参数。fileType 仅适用于支付宝小程序，适配器不使用它。
type UniUploadOptions = Omit<
  Parameters<Uni['uploadFile']>[0],
  'url' | 'timeout' | 'success' | 'fail' | 'complete' | 'header' | 'formData' | 'fileType'
>
type UniDownloadOptions = Omit<
  Parameters<Uni['downloadFile']>[0],
  'url' | 'timeout' | 'success' | 'fail' | 'complete' | 'header'
>

interface UniRequestHooks {
  onHeadersReceived?: UniRequestHeadersListener
}

declare module 'axios' {
  type UniAxiosResponseResult<T, R, D, P> = R extends AxiosResponseDefault
    ? Awaited<AxiosPromise<T, D, P>>
    : R

  export interface AxiosRequestConfig extends UniRequestOptions,
    UniUploadOptions,
    UniDownloadOptions,
    UniRequestHooks {}

  export interface AxiosResponse {
    cookies?: string[]
  }

  // axios 1.22 已在 ESM 和 CJS 声明中导出 AxiosResponseDefault。
  // 保留 R 泛型以对齐 axios 自带方法，支持响应拦截器解包返回值。
  export interface Axios {
    upload: <T = any, R = AxiosResponseDefault, D = any, P = any>(
      url: string,
      data?: D,
      config?: AxiosRequestConfig<D, P>,
    ) => Promise<UniAxiosResponseResult<T, R, D, P>>

    download: <T = any, R = AxiosResponseDefault, D = any, P = any>(
      url: string,
      config?: AxiosRequestConfig<D, P>,
    ) => Promise<UniAxiosResponseResult<T, R, D, P>>
  }
}

export {}
