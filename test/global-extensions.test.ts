import type { AxiosRequestConfig, AxiosResponse } from 'axios'
import axios, { AxiosError } from 'axios'
import { describe, expect, expectTypeOf, it } from 'vitest'
// 引入入口以触发 axios 的类型增强。运行时断言与类型断言都依赖这次导入。
import { createUniAppAxiosAdapter } from '../src'

// 锁定 globalExtensions.ts 的公开类型契约。
// pnpm typecheck（tsc --noEmit）覆盖本文件。
// 只引用 `Uni['request']` 的上层 API，类型增强才能随 uni 类型包变化。
describe('axiosRequestConfig uni extension', () => {
  it('accepts uni-native request options', () => {
    const config: AxiosRequestConfig = {
      url: '/api',
      enableHttp2: true,
      enableQuic: true,
      enableCache: true,
      withCredentials: true,
      sslVerify: false,
      firstIpv4: true,
      timeout: 1000,
    }
    expect(config.url).toBe('/api')
  })

  it('keeps axios-native options and url optional', () => {
    const withBody: AxiosRequestConfig = {
      url: '/api',
      method: 'PATCH',
      data: { a: 1 },
    }
    const bare: AxiosRequestConfig = {}
    expect(withBody.url).toBe('/api')
    expectTypeOf(bare.url).toEqualTypeOf<string | undefined>()
  })

  it('rejects an option that neither axios nor uni defines', () => {
    // 负向断言：缺了它，增强可能退化成 index signature，拼写错误就再也报不出来。
    // 必须用对象字面量，经过中间变量会绕过 excess property check。
    // @ts-expect-error unknown option must be rejected
    const rejected: AxiosRequestConfig = { url: '/api', notARealOption: 1 }
    expect(rejected.url).toBe('/api')
  })

  it('adds cookies to AxiosResponse', () => {
    expectTypeOf<AxiosResponse['cookies']>().toEqualTypeOf<string[] | undefined>()
    expect(new AxiosError('x').isAxiosError).toBe(true)
  })

  it('types onHeadersReceived as the task listener', () => {
    // 该配置项是回调本身，不是任务对象上的注册方法。
    expectTypeOf<NonNullable<AxiosRequestConfig['onHeadersReceived']>>()
      .toEqualTypeOf<Parameters<UniNamespace.RequestTask['onHeadersReceived']>[0]>()
  })

  it('accepts the documented onHeadersReceived method', () => {
    // README 的示例读 result.header。strict 下不能报隐式 any。
    const config: AxiosRequestConfig = {
      url: '/api',
      onHeadersReceived(result) {
        expectTypeOf(result).toBeAny()
      },
    }
    expect(config.url).toBe('/api')
  })
})

describe('axios upload/download augmentation', () => {
  const instance = axios.create({
    adapter: createUniAppAxiosAdapter(),
  })

  it('exposes upload and download on every instance', () => {
    expect(typeof instance.upload).toBe('function')
    expect(typeof instance.download).toBe('function')
  })
})
