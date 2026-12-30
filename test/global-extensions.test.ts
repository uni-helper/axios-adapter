import type { AxiosRequestConfig, AxiosResponse } from 'axios'
import axios, { AxiosError } from 'axios'
import { describe, expect, expectTypeOf, it } from 'vitest'
// 引入入口文件以加载 axios 全局类型扩展。
import { createUniAppAxiosAdapter } from '../src'

// 验证 globalExtensions.ts 的公开类型契约。
// 类型扩展派生自 Uni['request']，会随安装的 uni 类型包同步更新。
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
    // 负向断言：防止类型扩展退化为索引签名而放过未知选项。
    // 使用对象字面量以触发多余属性检查。
    // @ts-expect-error unknown option must be rejected
    const rejected: AxiosRequestConfig = { url: '/api', notARealOption: 1 }
    expect(rejected.url).toBe('/api')
  })

  it('adds cookies to AxiosResponse', () => {
    expectTypeOf<AxiosResponse['cookies']>().toEqualTypeOf<string[] | undefined>()
    expect(new AxiosError('x').isAxiosError).toBe(true)
  })

  it('types onHeadersReceived as the task listener', () => {
    // onHeadersReceived 的类型是回调函数本身，不是任务对象上的注册方法。
    expectTypeOf<NonNullable<AxiosRequestConfig['onHeadersReceived']>>()
      .toEqualTypeOf<Parameters<UniNamespace.RequestTask['onHeadersReceived']>[0]>()
  })

  it('accepts the documented onHeadersReceived method', () => {
    // README 示例读取 result.header。strict 模式下不能产生隐式 any。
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
