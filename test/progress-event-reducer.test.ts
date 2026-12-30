import { describe, expect, it, vi } from 'vitest'
import { progressEventReducer } from '../src/utils'

describe('progressEventReducer', () => {
  it('reads upload byte counts from totalBytesSent', () => {
    const listener = vi.fn()
    const push = progressEventReducer(listener)

    push({ progress: 50, totalBytesSent: 50, totalBytesExpectedToSend: 100 })

    expect(listener).toHaveBeenCalledWith(expect.objectContaining({
      loaded: 50,
      total: 100,
      progress: 0.5,
      bytes: 50,
      upload: true,
      lengthComputable: true,
    }))
  })

  it('reads download byte counts from totalBytesWritten', () => {
    const listener = vi.fn()
    const push = progressEventReducer(listener, true)

    push({ progress: 25, totalBytesWritten: 25, totalBytesExpectedToWrite: 100 })

    expect(listener).toHaveBeenCalledWith(expect.objectContaining({
      loaded: 25,
      total: 100,
      progress: 0.25,
      bytes: 25,
      download: true,
      lengthComputable: true,
    }))
  })

  it('marks unknown or non-positive totals as not lengthComputable', () => {
    const listener = vi.fn()
    const push = progressEventReducer(listener, true)

    push({ totalBytesWritten: 40, totalBytesExpectedToWrite: 0 })
    push({ totalBytesWritten: 60, totalBytesExpectedToWrite: -1 })

    expect(listener).toHaveBeenNthCalledWith(1, expect.objectContaining({
      loaded: 40,
      total: undefined,
      progress: undefined,
      lengthComputable: false,
      download: true,
    }))
    expect(listener).toHaveBeenNthCalledWith(2, expect.objectContaining({
      loaded: 60,
      total: undefined,
      progress: undefined,
      lengthComputable: false,
      download: true,
    }))
  })

  it('clamps non-monotonic byte counts and honors explicit direction', () => {
    const listener = vi.fn()
    const push = progressEventReducer(listener, true)

    push({ totalBytesWritten: 50, totalBytesExpectedToWrite: 100 })
    push({ totalBytesWritten: 30, totalBytesExpectedToWrite: 100 })
    push({})

    expect(listener).toHaveBeenNthCalledWith(2, expect.objectContaining({
      loaded: 30,
      bytes: 0,
      download: true,
    }))
    expect(listener).toHaveBeenNthCalledWith(3, expect.objectContaining({
      loaded: 0,
      bytes: 0,
      download: true,
    }))
  })
})
