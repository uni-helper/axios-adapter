// 把 uni-app 的请求参数并入 AxiosRequestConfig。用户无需自行声明就能透传
// enableHttp2、enableQuic 等平台参数。
// 类型取自 uni.request 的实参类型，不重写选项列表。uni 类型包更新后自动跟随。
// 回调(success/fail/complete)与 header 由适配器处理，需要排除。
type UniRequestOptions = Omit<
  Parameters<Uni['request']>[0],
  'success' | 'fail' | 'complete' | 'header'
>

// onHeadersReceived 在任务对象上，不在请求参数里，单独补入。
// 用任务方法的首个参数类型，避免把方法签名本身当成配置项。
type UniRequestHeadersListener = Parameters<UniNamespace.RequestTask['onHeadersReceived']>[0]

// 上传、下载各自的专有参数（file、filePath、name、files），同样取实参类型。
// fileType 只对支付宝小程序的 file 参数有效，适配器不用它，故排除。
type UniUploadOptions = Omit<
  Parameters<Uni['uploadFile']>[0],
  'success' | 'fail' | 'complete' | 'header' | 'formData' | 'fileType'
>
type UniDownloadOptions = Omit<
  Parameters<Uni['downloadFile']>[0],
  'success' | 'fail' | 'complete' | 'header'
>

interface UniRequestHooks {
  onHeadersReceived?: UniRequestHeadersListener
}

declare module 'axios' {
  export interface AxiosRequestConfig extends UniRequestOptions,
    UniUploadOptions,
    UniDownloadOptions,
    UniRequestHooks {}

  export interface AxiosResponse {
    cookies?: string[]
  }

  // axios 1.19 起 request 的返回类型改为 AxiosResponseResult<T, R, D, P>。
  // R 的默认值 AxiosResponseDefault 未导出，无法在这里复刻 Promise<R> 的透传。
  // 因此直接声明解析后的返回类型（AxiosPromise 即 AxiosResponse<T, D, {}, P>）。
  // 泛型顺序与 axios 自带方法一致：T 在前，去掉 R。
  export interface Axios {
    upload: <T = any, D = any, P = any>(
      url: string,
      data?: D,
      config?: AxiosRequestConfig<D, P>,
    ) => AxiosPromise<T, D, P>

    download: <T = any, D = any, P = any>(
      url: string,
      config?: AxiosRequestConfig<D, P>,
    ) => AxiosPromise<T, D, P>
  }
}

export {}
