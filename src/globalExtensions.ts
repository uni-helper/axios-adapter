// 把 uni-app 的请求参数并入 AxiosRequestConfig，用户无需自行声明即可透传
// enableHttp2、enableQuic 等平台参数。
// 这里取 `uni.request` 的实参类型，而不是写死 UniApp 命名空间：uni-app x
// (@dcloudio/uni-app-x) 不提供该命名空间，命名空间写法在其下直接编译失败。
// 回调(success/fail/complete)与 header 由适配器自行处理，需排除。
type UniRequestOptions = Omit<
  Parameters<Uni['request']>[0],
  'success' | 'fail' | 'complete' | 'header'
>

// onHeadersReceived 只存在于任务对象上，不属于请求参数，单独补入。
type UniRequestTask = ReturnType<Uni['request']>

// 上传/下载各自的专有参数（file、filePath、name、files），
// 同样取实参类型以兼容 uni-app x。
type UniUploadOptions = Omit<
  Parameters<Uni['uploadFile']>[0],
  'success' | 'fail' | 'complete' | 'header' | 'formData'
>
type UniDownloadOptions = Omit<
  Parameters<Uni['downloadFile']>[0],
  'success' | 'fail' | 'complete' | 'header'
>

declare module 'axios' {
  export interface AxiosRequestConfig extends UniRequestOptions,
    UniUploadOptions,
    UniDownloadOptions,
    Partial<Pick<UniRequestTask, 'onHeadersReceived'>> {}

  export interface AxiosResponse {
    cookies?: string[]
  }

  // axios 1.19 起 request 的返回类型改为 AxiosResponseResult<T, R, D, P>，
  // 其 R 默认值 AxiosResponseDefault 未导出，无法在此复刻 Promise<R> 的透传写法，
  // 因此直接声明解析后的返回类型（AxiosPromise 即 AxiosResponse<T, D, {}, P>），
  // 泛型顺序与 axios 自带方法一致（T 在前，去掉 R）。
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
