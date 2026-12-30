import type { AxiosRequestConfig, InternalAxiosRequestConfig } from 'axios'
import { CanceledError } from 'axios'

// 三个 uni 网络任务对象均提供 abort。取消逻辑只依赖 abort。
interface AbortableTask {
  abort?: () => void
}

// 统一处理 AbortController signal 和旧版 CancelToken。
// 在请求发起时调用 subscribe，在 complete 回调中调用 unsubscribeAll。
export default class OnCanceled<T> {
  config: AxiosRequestConfig<T>
  // 保存当前注册的取消监听清理函数。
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

    // 注册监听前先检查已取消状态。提前返回不会泄漏另一个取消来源。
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

    // signal 回调接收 DOM Event，cancelToken 回调接收 CanceledError 或任意值。
    // 小程序运行时没有 Event 构造器，不要使用 instanceof Event 判断取消来源。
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

    // 先保存清理函数再注册监听。同步触发取消时也能解绑两个来源。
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
