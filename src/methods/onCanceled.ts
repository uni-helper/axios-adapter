import type { AxiosRequestConfig, InternalAxiosRequestConfig } from 'axios'
import { CanceledError } from 'axios'

// 三个 uni 网络 API 的任务对象都提供 abort。其余成员各平台不同，这里只依赖 abort。
interface AbortableTask {
  abort?: () => void
}

// 统一处理请求取消，兼容两种机制：
// - cancelToken：axios 旧 API，已废弃，但仍需支持。
// - AbortController signal：现代标准 API。
// subscribe 在请求发起时调用。unsubscribe 在 complete 回调中清理监听。
export default class OnCanceled<T> {
  config: AxiosRequestConfig<T>
  // 两个取消来源共用同一个清理指针。保存的是当前已注册的那个。
  private unsubscribe?: () => void
  constructor(config: AxiosRequestConfig<T>) {
    this.config = config
  }

  subscribe(
    task: AbortableTask | undefined,
    reject: (reason?: unknown) => void,
    onCancel?: () => void,
  ): void {
    const { cancelToken, signal } = this.config
    if (!cancelToken && !signal)
      return

    let canceled = false

    // 在注册任何监听前先处理已取消状态，避免提前 return 时泄漏另一个取消来源。
    if (cancelToken?.reason) {
      canceled = true
      onCancel?.()
      reject(cancelToken.reason)
      return
    }

    if (signal?.aborted) {
      canceled = true
      onCancel?.()
      reject(new CanceledError(undefined, this.config as InternalAxiosRequestConfig, task))
      return
    }

    // signal 与 cancelToken 的回调参数不同。signal 给 DOM Event，
    // cancelToken 给调用方传入的 CanceledError 或任意值。两者各自构造。
    // 不用 instanceof 判断：小程序运行时没有 Event 构造器，构造器判断恒为假。
    const onAbort = (): void => {
      if (canceled)
        return
      canceled = true
      this.unsubscribeAll()
      onCancel?.()
      reject(new CanceledError(undefined, this.config as InternalAxiosRequestConfig, task))
      task?.abort?.()
    }
    const onTokenCanceled = (cancel?: unknown): void => {
      if (canceled)
        return
      canceled = true
      this.unsubscribeAll()
      onCancel?.()
      reject(cancel)
      task?.abort?.()
    }

    // 先保存清理函数再注册监听，保证同步触发取消时也能解绑两个来源。
    this.unsubscribe = (): void => {
      cancelToken?.unsubscribe(onTokenCanceled)
      signal?.removeEventListener?.('abort', onAbort)
    }

    if (cancelToken)
      cancelToken.subscribe(onTokenCanceled)

    if (!canceled && signal)
      signal.addEventListener?.('abort', onAbort)
  }

  unsubscribeAll(): void {
    this.unsubscribe?.()
    this.unsubscribe = undefined
  }
}
