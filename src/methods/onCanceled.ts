import type { AxiosRequestConfig, InternalAxiosRequestConfig } from 'axios'
import { CanceledError } from 'axios'

// 三个 uni 网络 API 的任务对象都提供 abort，其余成员各平台不同，这里只依赖 abort。
interface AbortableTask {
  abort?: () => void
}

// 统一处理请求取消逻辑，同时兼容两种取消机制：
// - cancelToken（axios 旧版 API，已废弃但仍需支持）
// - AbortController signal（现代标准 API）
// subscribe 在请求发起时调用，unsubscribe 在 complete 回调中清理监听。
export default class OnCanceled<T> {
  config: AxiosRequestConfig<T>
  // 两个取消来源用同一个清理指针；保存的是「当前已注册的那个」。
  private unsubscribe?: () => void
  constructor(config: AxiosRequestConfig<T>) {
    this.config = config
  }

  subscribe(task: AbortableTask, reject: (reason?: unknown) => void): void {
    const { cancelToken, signal } = this.config
    if (!cancelToken && !signal)
      return

    // signal 与 cancelToken 的回调参数不同：前者是 DOM Event，后者是调用方给的
    // CanceledError 或任意值。各自构造，不靠 instanceof 判断——小程序运行时
    // 没有 Event 构造器，构造器判断会恒假。
    const onAbort = (): void => {
      reject(new CanceledError(undefined, this.config as InternalAxiosRequestConfig, task))
      task.abort?.()
    }
    const onTokenCanceled = (cancel?: unknown): void => {
      reject(cancel)
      task.abort?.()
    }

    if (cancelToken)
      cancelToken.subscribe(onTokenCanceled)

    if (signal) {
      // signal 可能在订阅前就已 abort，此时直接触发取消
      if (signal.aborted) {
        onAbort()
        return
      }
      signal.addEventListener?.('abort', onAbort)
    }

    this.unsubscribe = (): void => {
      cancelToken?.unsubscribe(onTokenCanceled)
      signal?.removeEventListener?.('abort', onAbort)
    }
  }

  unsubscribeAll(): void {
    this.unsubscribe?.()
    this.unsubscribe = undefined
  }
}
