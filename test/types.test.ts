import type { AxiosPromise, AxiosResponseDefault } from 'axios'
import type { UserOptions } from '../src'
import axios from 'axios'
import { describe, expect, expectTypeOf, it } from 'vitest'
import { createUniAppAxiosAdapter } from '../src'

// 锁定 upload/download 的公开类型契约。expectTypeOf 断言由 pnpm typecheck（tsc
// --noEmit，覆盖 test/ 目录）强制执行，vitest 运行时只是空操作。
// 泛型行为与 axios 1.22 自带方法一致：<T = any, R = AxiosResponseDefault, D = any, P = any>。
const instance = axios.create({
  adapter: createUniAppAxiosAdapter(),
})

describe('upload/download type contract', () => {
  it('exports the adapter options type', () => {
    // 参数类型必须可引用，否则使用者无法复用或扩展它。
    const options: UserOptions = {}
    expect(options).toEqual({})
    expectTypeOf<Parameters<typeof createUniAppAxiosAdapter>[0]>()
      .toEqualTypeOf<UserOptions | undefined>()
  })

  it('download<T> resolves AxiosPromise<T>', async () => {
    const promise = instance.download<{ filePath: string }>('https://example.com/download')
    expectTypeOf(promise).toEqualTypeOf<AxiosPromise<{ filePath: string }>>()
    expect((await promise).status).toBe(200)
  })

  it('download<T, R> supports custom unwrapped response type R', async () => {
    const promise = instance.download<any, { status: number }>('https://example.com/download')
    expectTypeOf(promise).toEqualTypeOf<Promise<{ status: number }>>()
    expect((await promise).status).toBe(200)
  })

  it('upload<T, R, D> threads explicit D into the response', async () => {
    const promise = instance.upload<{ id: number }, AxiosResponseDefault, FormData>('https://example.com/upload', new FormData())
    expectTypeOf(promise).toEqualTypeOf<AxiosPromise<{ id: number }, FormData, any>>()
    expect((await promise).status).toBe(200)
  })

  it('config.params threads P through to the response', async () => {
    const promise = instance.download('https://example.com/download', {
      params: { page: 1 },
    })
    expectTypeOf(promise).toEqualTypeOf<AxiosPromise<any, any, { page: number }>>()
    expect((await promise).status).toBe(200)
  })
})
