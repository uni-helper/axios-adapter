import type { InternalAxiosRequestConfig } from 'axios'
import { describe, expect, it } from 'vitest'
import { resolveUniAppRequestOptions, toAxiosError } from '../src/utils'

describe('resolveUniAppRequestOptions', () => {
  it('default', () => {
    expect(resolveUniAppRequestOptions({})).toMatchInlineSnapshot(`
      {
        "dataType": undefined,
        "header": {},
        "responseType": "text",
        "timeout": 60000,
        "url": "",
      }
    `)
  })
  it('custom config', () => {
    expect(resolveUniAppRequestOptions({
      baseURL: 'https://example.com',
      url: '/axios',
      method: 'post',
      responseType: 'text',
      data: {},
      headers: {
        hello: 'world',
      },
      auth: {
        password: 'pwd',
        username: 'uname',
      },
      timeout: 80000,
    })).toMatchInlineSnapshot(`
      {
        "dataType": "text",
        "header": {
          "Authorization": "Basic dW5hbWU6cHdk",
          "hello": "world",
        },
        "responseType": "text",
        "timeout": 80000,
        "url": "https://example.com/axios",
      }
    `)
  })
  it('passes only uni options through, not axios-owned config keys', () => {
    // axios 的 config 有 20 多个自有键；把它们传给 uni 会过一次原生 bridge。
    const options = resolveUniAppRequestOptions({
      url: '/x',
      params: { a: 1 },
      signal: new AbortController().signal,
      validateStatus: () => true,
      transformRequest: [],
      transitional: { silentJSONParsing: true },
      maxBodyLength: 10,
      xsrfCookieName: 'XSRF',
      enableHttp2: true,
      withCredentials: true,
    })
    expect(Object.keys(options).sort()).toEqual([
      'dataType',
      'enableHttp2',
      'header',
      'responseType',
      'timeout',
      'url',
      'withCredentials',
    ])
  })
  it('forwards every documented uni request option', () => {
    // 白名单必须覆盖 @dcloudio/types里 RequestOptions 的全部专有字段；
    // 漏一个，该选项就会被静默丢弃。
    const all = {
      enableHttp2: true,
      enableQuic: true,
      enableCache: true,
      enableHttpDNS: true,
      httpDNSServiceId: 'id',
      httpDNSTimeout: 3000,
      enableChunked: true,
      enableCookie: true,
      enableProfile: true,
      cloudCache: true,
      defer: true,
      redirect: 'manual' as const,
      withCredentials: true,
      sslVerify: false,
      firstIpv4: true,
      forceCellularNetwork: true,
      useHighPerformanceMode: true,
    }
    const options = resolveUniAppRequestOptions({ url: '/x', ...all })
    for (const [key, value] of Object.entries(all)) {
      expect(options[key as keyof typeof options]).toBe(value)
    }
  })
  it('lets an explicit dataType override the responseType mapping', () => {
    // dataType 决定 uni 是否对响应执行 JSON.parse。用户显式传入时必须生效，
    // 否则 axios 拿到的是解析后的对象，而不是调用方要求的字符串。
    expect(resolveUniAppRequestOptions({ url: '/x', dataType: 'text' }).dataType).toBe('text')
    expect(resolveUniAppRequestOptions({
      url: '/x',
      dataType: 'text',
      responseType: 'json',
    }).dataType).toBe('text')
  })
  it('translates axios timeout semantics into uni timeout semantics', () => {
    // 两个框架对 0 的含义相反：axios 0 = 不超时，uni 0 = 立即超时。
    // 直接透传 0 会让请求立刻超时（实测回归）。
    expect(resolveUniAppRequestOptions({}).timeout).toBe(60000)
    expect(resolveUniAppRequestOptions({ timeout: 0 }).timeout).toBe(2147483647)
    expect(resolveUniAppRequestOptions({ timeout: Number.POSITIVE_INFINITY }).timeout).toBe(2147483647)
    expect(resolveUniAppRequestOptions({ timeout: 9999999999 }).timeout).toBe(2147483647)
    expect(resolveUniAppRequestOptions({ timeout: 5000 }).timeout).toBe(5000)
  })
  it('joins array header values into strings', () => {
    const options = resolveUniAppRequestOptions({
      url: '/x',
      headers: {
        'x-multi': ['a', 'b'],
      },
    })
    expect(options.header['x-multi']).toBe('a, b')
  })
  it('encodes Basic auth without global btoa in mini-programs', () => {
    const globals = globalThis as { btoa?: typeof btoa }
    const savedBtoa = globals.btoa
    delete globals.btoa
    try {
      const ascii = resolveUniAppRequestOptions({
        auth: { username: 'uname', password: 'pwd' },
      })
      expect(ascii.header.Authorization).toBe(`Basic ${savedBtoa!('uname:pwd')}`)

      const utf8 = resolveUniAppRequestOptions({
        auth: { username: 'üser', password: 'pwd' },
        transitional: { encodeBasicAuthUsername: true },
      })
      const expectedUtf8 = savedBtoa!(String.fromCharCode(...new TextEncoder().encode('üser:pwd')))
      expect(utf8.header.Authorization).toBe(`Basic ${expectedUtf8}`)

      expect(() => resolveUniAppRequestOptions({
        auth: { username: '张三', password: 'pwd' },
      })).toThrowError(expect.objectContaining({
        code: 'ERR_BAD_OPTION_VALUE',
        isAxiosError: true,
      }))
    }
    finally {
      globals.btoa = savedBtoa
    }
  })
  it('maps fail timeout with timeoutErrorMessage and fail abort to ECONNABORTED', () => {
    const config = {
      timeoutErrorMessage: 'custom timeout',
    } as InternalAxiosRequestConfig
    const timeoutErr = toAxiosError({ errMsg: 'request:fail timeout' }, 'request', config, {})
    expect(timeoutErr.code).toBe('ETIMEDOUT')
    expect(timeoutErr.message).toBe('custom timeout')

    const abortErr = toAxiosError({ errMsg: 'request:fail abort' }, 'request', config, {})
    expect(abortErr.code).toBe('ECONNABORTED')
    expect(abortErr.message).toBe('request:fail abort')
  })
  it('honors allowAbsoluteUrls: false when combining baseURL with an absolute url', () => {
    const target = { baseURL: 'https://example.com', url: 'https://other.com/api' }
    // 默认保留绝对地址
    expect(resolveUniAppRequestOptions(target).url).toBe('https://other.com/api')
    // 显式关闭后与 axios 一样拼到 baseURL 后面
    expect(resolveUniAppRequestOptions({ ...target, allowAbsoluteUrls: false }).url)
      .toBe('https://example.com/https://other.com/api')
  })
  it('combines a slash-only baseURL with the root path (axios 1.22 combineURLs)', () => {
    // axios 1.22 起 combineURLs 对纯斜杠 baseURL 返回根路径；适配器复用 axios 的实现，
    // 这里钉住该行为，升级 axios 时能发现调用面变化。
    expect(resolveUniAppRequestOptions({
      baseURL: '/',
      url: 'users',
    }).url).toBe('/users')
  })
  it('keeps a nullish url out of the request path instead of throwing (axios 1.22 assertValidRequestUrl)', () => {
    // axios 1.22 只对内置 adapter 校验空 url；自定义 adapter 不受影响，
    // 适配器把空 url 变成空串交给 uni，而不是抛 ERR_INVALID_URL。
    expect(resolveUniAppRequestOptions({ baseURL: 'https://example.com' }).url)
      .toBe('https://example.com')
  })
  it('wraps an unencodable Basic auth username in an AxiosError', () => {
    // 未开启 encodeBasicAuthUsername 时用户名按原字节发送，超出 Latin-1 的字符会让 btoa 抛错
    expect(() => resolveUniAppRequestOptions({
      auth: { username: '张三', password: 'pwd' },
    })).toThrowError(expect.objectContaining({
      code: 'ERR_BAD_OPTION_VALUE',
      isAxiosError: true,
    }))
  })
  it('auth encodes a non-ASCII username only when transitional.encodeBasicAuthUsername is true', () => {
    const auth = { username: 'üser', password: 'pwd' }
    // 期望值用 TextEncoder + btoa 独立算出，不经由适配器里的 encodeUTF8
    const asSentBytes = btoa('üser:pwd')
    const asUTF8 = btoa(String.fromCharCode(...new TextEncoder().encode('üser:pwd')))
    expect(asSentBytes).not.toBe(asUTF8)

    expect(resolveUniAppRequestOptions({ auth }).header.Authorization)
      .toBe(`Basic ${asSentBytes}`)
    expect(resolveUniAppRequestOptions({
      auth,
      transitional: { encodeBasicAuthUsername: true },
    }).header.Authorization)
      .toBe(`Basic ${asUTF8}`)
  })
})
