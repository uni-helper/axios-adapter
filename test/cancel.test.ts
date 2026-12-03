import axios from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createUniAppAxiosAdapter } from '../src'

// 取消路径此前完全没有测试。这里覆盖三种来源：
// - AbortController signal（现代标准 API）
// - 预取消的 signal（订阅前就已 abort）
// - cancelToken（axios 旧版 API）
// 关键前提：小程序运行时没有 Event 构造器，取消逻辑不能靠 instanceof Event 判断。

function createInstance() {
  return axios.create({
    adapter: createUniAppAxiosAdapter(),
    baseURL: 'https://example.com',
  })
}

// 让下一次 uni.request 挂起，直到测试主动 abort，以便观察取消行为
function mockPendingRequest(abort: ReturnType<typeof vi.fn>) {
  vi.mocked(uni.request).mockImplementationOnce(((options: UniApp.RequestOptions) => {
    setTimeout(() => options.success?.({
      statusCode: 200,
      data: 'late',
      header: {},
      errMsg: 'request:ok',
      cookies: [],
    }), 5000)
    return {
      abort,
      offHeadersReceived: vi.fn(),
      onHeadersReceived: vi.fn(),
    } as unknown as UniNamespace.RequestTask
  }) as unknown as typeof uni.request)
}

describe('request cancellation', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('rejects with a CanceledError when signal aborts', async () => {
    const abort = vi.fn()
    mockPendingRequest(abort)
    const controller = new AbortController()

    const pending = createInstance().get('/slow', { signal: controller.signal }).catch(e => e)
    await new Promise(resolve => setTimeout(resolve, 10))
    controller.abort()
    const error = await pending

    expect(axios.isCancel(error)).toBe(true)
    expect(error.code).toBe('ERR_CANCELED')
    expect(abort).toHaveBeenCalledOnce()
  })

  it('still cancels when the runtime has no Event constructor', async () => {
    // 小程序运行时没有 Event；旧实现用 `instanceof Event` 判断来源，
    // 守卫会让条件恒假，signal 取消会被当成普通错误透传。
    const globals = globalThis as { Event?: unknown }
    const savedEvent = globals.Event
    delete globals.Event
    try {
      const abort = vi.fn()
      mockPendingRequest(abort)
      const controller = new AbortController()

      const pending = createInstance().get('/slow', { signal: controller.signal }).catch(e => e)
      await new Promise(resolve => setTimeout(resolve, 10))
      controller.abort()
      const error = await pending

      expect(axios.isCancel(error)).toBe(true)
      expect(error.code).toBe('ERR_CANCELED')
      expect(abort).toHaveBeenCalledOnce()
    }
    finally {
      globals.Event = savedEvent
    }
  })

  it('cancels without calling abort when the signal is already aborted', async () => {
    const abort = vi.fn()
    mockPendingRequest(abort)
    const controller = new AbortController()
    controller.abort()

    const error = await createInstance().get('/slow', { signal: controller.signal }).catch(e => e)

    expect(axios.isCancel(error)).toBe(true)
    // 请求尚未真正发出，不该调用 abort
    expect(abort).not.toHaveBeenCalled()
  })

  it('passes the cancelToken reason through unchanged', async () => {
    const abort = vi.fn()
    mockPendingRequest(abort)
    const source = axios.CancelToken.source()

    const pending = createInstance().get('/slow', { cancelToken: source.token }).catch(e => e)
    await new Promise(resolve => setTimeout(resolve, 10))
    source.cancel('user aborted')
    const error = await pending

    expect(axios.isCancel(error)).toBe(true)
    expect(error.message).toBe('user aborted')
    expect(abort).toHaveBeenCalledOnce()
  })
})
