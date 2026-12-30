// 把 uni-app 的请求参数并入 AxiosRequestConfig。用户无需自行声明就能透传
// enableHttp2、enableQuic 等平台参数。
// 类型取自 uni.request 的实参类型，不重写选项列表。uni 类型包更新后自动跟随。
// 回调(success/fail/complete)、header 以及与 axios 自有定义冲突的键需要排除，
// 否则开启 skipLibCheck: false 时声明合并会触发 TS2430。
type UniRequestOptions = Omit<
  Parameters<Uni['request']>[0],
  'url' | 'data' | 'method' | 'timeout' | 'responseType' | 'withCredentials' | 'success' | 'fail' | 'complete' | 'header'
>

// onHeadersReceived 在任务对象上，不在请求参数里，单独补入。
// 用任务方法的首个参数类型，避免把方法签名本身当成配置项。
type UniRequestHeadersListener = Parameters<UniNamespace.RequestTask['onHeadersReceived']>[0]

// 上传、下载各自的专有参数（file、filePath、name、files），同样取实参类型。
// fileType 只对支付宝小程序的 file 参数有效，适配器不用它，故排除。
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

  // axios 1.22 的 ESM/CJS 类型声明均已导出 AxiosResponseDefault，
  // 恢复 R 泛型以与 axios 自带方法对齐，方便拦截器解包响应数据的项目声明返回类型。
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
