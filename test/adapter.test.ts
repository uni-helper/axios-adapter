import { Buffer } from 'node:buffer'
import axios from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createUniAppAxiosAdapter } from '../src'

const adapter = createUniAppAxiosAdapter()

// 让下一次 uni.request 调用走 fail 回调。
function mockRequestFail(payload: unknown) {
  vi.mocked(uni.request).mockImplementationOnce(((options: UniApp.RequestOptions) => {
    setTimeout(() => options.fail?.(payload as any))
    return {
      abort: vi.fn(),
      offHeadersReceived: vi.fn(),
      onHeadersReceived: vi.fn(),
    } as unknown as UniNamespace.RequestTask
  }) as unknown as typeof uni.request)
}

// 让下一次 uni.downloadFile 调用走 fail 回调。
function mockDownloadFail(payload: unknown) {
  vi.mocked(uni.downloadFile).mockImplementationOnce(((options: UniApp.DownloadFileOption) => {
    setTimeout(() => options.fail?.(payload as any))
    return {
      abort: vi.fn(),
      offHeadersReceived: vi.fn(),
      onHeadersReceived: vi.fn(),
      onProgressUpdate: vi.fn(),
      offProgressUpdate: vi.fn(),
    } as unknown as UniNamespace.DownloadTask
  }) as unknown as typeof uni.downloadFile)
}

describe('createUniAppAxiosAdapter', () => {
  it('should return a function', () => {
    expect(typeof adapter).toBe('function')
  })
})

describe('axios instance with UniApp adapter', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })
  const instance = axios.create({
    adapter,
    baseURL: 'https://example.com',
  })

  it('should have download method', () => {
    expect(typeof instance.download).toBe('function')
  })

  it('should have upload method', () => {
    expect(typeof instance.upload).toBe('function')
  })

  it('should make a get request', async () => {
    const response = await instance.get('/get')
    expect(response.status).toBe(200)
    expect(response.data).toMatchInlineSnapshot(`
      {
        "method": "GET",
      }
    `)
  })
  it('should make a post request', async () => {
    const response = await instance.post('/post')
    expect(response.status).toBe(200)
    expect(response.data).toMatchInlineSnapshot(`
      {
        "method": "POST",
      }
    `)
  })
  it('should have uni.request options', async () => {
    await instance.get('/get', {
      enableCache: true,
      enableChunked: true,
      enableCookie: true,
      enableHttp2: true,
      enableHttpDNS: true,
      enableQuic: true,
    })
    expect(uni.request).toHaveBeenCalledWith(expect.objectContaining({
      url: 'https://example.com/get',
      method: 'GET',
      enableCache: true,
      enableChunked: true,
      enableCookie: true,
      enableHttp2: true,
      enableHttpDNS: true,
      enableQuic: true,
    }))
  })

  it('should make a download request', async () => {
    const response = await instance.download('https://example.com/download')
    expect(response.status).toBe(200)
    expect(response.data).toBeInstanceOf(Buffer)
  })
  it('should make an upload request', async () => {
    const data = new FormData()
    data.append('file', new Blob(['hello world']))
    const response = await instance.upload('https://example.com/upload', data)
    expect(response.status).toBe(200)
  })

  it('maps a fail status error to error.response and a settle-style code', async () => {
    // uni-app 可能通过 fail 回调上报 HTTP 错误状态。适配器需要构造 error.response。
    mockRequestFail({ errMsg: 'request:fail http status error', statusCode: 503 })

    const error = await instance.get('/service-unavailable').catch(e => e)

    // 5xx 状态码对应 ERR_BAD_RESPONSE，消息格式与 axios settle 一致。
    expect(error.code).toBe('ERR_BAD_RESPONSE')
    expect(error.message).toBe('Request failed with status code 503')
    expect(error.response.status).toBe(503)
  })

  it('lets validateStatus accept a fail status error', async () => {
    mockRequestFail({ errMsg: 'request:fail http status error', statusCode: 503 })

    const response = await instance.get('/service-unavailable', {
      validateStatus: () => true,
    })

    expect(response.status).toBe(503)
  })

  it('does not fake error.response for unknown fail shapes', async () => {
    mockRequestFail({ errMsg: 'request:fail ssl handshake failed', errCode: 12 })

    const error = await instance.get('/bad-tls').catch(e => e)

    expect(error.message).toBe('request:fail ssl handshake failed')
    expect(error.response).toBeUndefined()
  })

  it('maps a download timeout to ETIMEDOUT', async () => {
    mockDownloadFail({ errMsg: 'downloadFile:fail timeout' })

    const error = await instance.download('https://example.com/download').catch(e => e)

    expect(error.code).toBe('ETIMEDOUT')
    expect(error.response).toBeUndefined()
  })

  it('rejects a download fail without an error argument instead of hanging', async () => {
    mockDownloadFail(undefined)

    const error = await instance.download('https://example.com/download').catch(e => e)

    expect(error.isAxiosError).toBe(true)
  })

  it('wires onUploadProgress to the upload task', async () => {
    const onProgressUpdate = vi.fn()
    vi.mocked(uni.uploadFile).mockImplementationOnce(((options: UniApp.UploadFileOption) => {
      setTimeout(() => {
        options.success?.({ statusCode: 200, errMsg: 'OK', data: 'ok' })
      })
      return {
        abort: vi.fn(),
        offHeadersReceived: vi.fn(),
        onHeadersReceived: vi.fn(),
        onProgressUpdate,
        offProgressUpdate: vi.fn(),
      } as unknown as UniNamespace.UploadTask
    }) as unknown as typeof uni.uploadFile)

    await instance.upload('https://example.com/upload', new FormData(), {
      onUploadProgress: () => {},
    })

    expect(onProgressUpdate).toHaveBeenCalledOnce()
  })

  it('defaults an absent method to undefined and lets uni apply GET', async () => {
    // resolveUniAppRequestOptions 不补默认 method，由 uni.request 自行默认使用 GET。
    await instance.get('/get')
    const sent = vi.mocked(uni.request).mock.calls.at(-1)![0]
    expect(sent.method).toBe('GET')
  })

  it('does not send the custom upload/download method names to uni', async () => {
    // 'upload' 和 'download' 是适配器专用方法名，不要传给 uni.uploadFile 或 uni.downloadFile。
    vi.mocked(uni.downloadFile).mockImplementationOnce(((options: UniApp.DownloadFileOption) => {
      setTimeout(() => options.success?.({ statusCode: 200, errMsg: 'OK', tempFilePath: 'tmp' }))
      return {
        abort: vi.fn(),
        offHeadersReceived: vi.fn(),
        onHeadersReceived: vi.fn(),
        onProgressUpdate: vi.fn(),
        offProgressUpdate: vi.fn(),
      } as unknown as UniNamespace.DownloadTask
    }) as unknown as typeof uni.downloadFile)

    await instance.download('https://example.com/download')

    const sent = vi.mocked(uni.downloadFile).mock.calls.at(-1)![0]
    expect(sent).not.toHaveProperty('method')
  })

  it('maps a FormData body to uni file and formData fields', async () => {
    // 将 FormData 中的文件放入 files，普通字段放入 formData。
    vi.mocked(uni.uploadFile).mockImplementationOnce(((options: UniApp.UploadFileOption) => {
      setTimeout(() => options.success?.({ statusCode: 200, errMsg: 'OK', data: 'ok' }))
      return {
        abort: vi.fn(),
        offHeadersReceived: vi.fn(),
        onHeadersReceived: vi.fn(),
        onProgressUpdate: vi.fn(),
        offProgressUpdate: vi.fn(),
      } as unknown as UniNamespace.UploadTask
    }) as unknown as typeof uni.uploadFile)

    const form = new FormData()
    const file = new File(['hi'], 'a.txt')
    form.append('file', file)
    form.append('tag', 'v1')

    await instance.upload('https://example.com/upload', form)

    const sent = vi.mocked(uni.uploadFile).mock.calls.at(-1)![0]
    // uni-h5 只接受 files 或 filePath。只传 file 会报 "file error"。
    expect(sent.files).toEqual([
      { name: 'file', file },
    ])
    expect(sent.formData).toEqual({ tag: 'v1' })
  })

  it('uses a File body directly as the upload file', async () => {
    vi.mocked(uni.uploadFile).mockImplementationOnce(((options: UniApp.UploadFileOption) => {
      setTimeout(() => options.success?.({ statusCode: 200, errMsg: 'OK', data: 'ok' }))
      return {
        abort: vi.fn(),
        offHeadersReceived: vi.fn(),
        onHeadersReceived: vi.fn(),
        onProgressUpdate: vi.fn(),
        offProgressUpdate: vi.fn(),
      } as unknown as UniNamespace.UploadTask
    }) as unknown as typeof uni.uploadFile)

    const file = new File(['hi'], 'a.txt')
    await instance.upload('https://example.com/upload', file)

    const sent = vi.mocked(uni.uploadFile).mock.calls.at(-1)![0]
    expect(sent.files).toEqual([
      { name: undefined, file },
    ])
    expect(sent.formData).toEqual({})
  })

  it('keeps every file when FormData has more than one', async () => {
    // FormData 包含多个文件时必须全部保留在 files 数组中。
    vi.mocked(uni.uploadFile).mockImplementationOnce(((options: UniApp.UploadFileOption) => {
      setTimeout(() => options.success?.({ statusCode: 200, errMsg: 'OK', data: 'ok' }))
      return {
        abort: vi.fn(),
        offHeadersReceived: vi.fn(),
        onHeadersReceived: vi.fn(),
        onProgressUpdate: vi.fn(),
        offProgressUpdate: vi.fn(),
      } as unknown as UniNamespace.UploadTask
    }) as unknown as typeof uni.uploadFile)

    const form = new FormData()
    form.append('first', new File(['1'], 'a.txt'))
    form.append('second', new File(['2'], 'b.txt'))
    form.append('tag', 'v1')
    await instance.upload('https://example.com/upload', form)

    const sent = vi.mocked(uni.uploadFile).mock.calls.at(-1)![0]
    expect(sent.files?.map(f => f.name)).toEqual(['first', 'second'])
    expect(sent.formData).toEqual({ tag: 'v1' })
  })

  it('rejects a Blob body on the uni.request path instead of sending "[object Blob]"', async () => {
    // uni.request 只原样发送 string 和 ArrayBuffer，Blob 会变成 "[object Blob]"。
    const error = await instance.post('/post', new Blob(['abc'])).catch(e => e)

    expect(error.isAxiosError).toBe(true)
    expect(error.code).toBe('ERR_NOT_SUPPORT')
  })

  it('rejects FormData on the uni.request path instead of sending an empty body', async () => {
    // uni.request 不能发送 FormData。在调用 uni.request 前直接以 ERR_NOT_SUPPORT 拒绝。
    const form = new FormData()
    form.append('file', new Blob(['x']), 'a.txt')

    const error = await instance.post('/post', form).catch(e => e)

    expect(error.isAxiosError).toBe(true)
    expect(error.code).toBe('ERR_NOT_SUPPORT')
    expect(uni.request).not.toHaveBeenCalled()
  })

  it('sends an empty url instead of undefined when neither url nor params exist', async () => {
    // buildURL 对空地址返回 undefined。uni.request 要求 url 为字符串，故回退为空串。
    // 此处使用不带 baseURL 的实例，防止地址被 baseURL 补全。
    const bareInstance = axios.create({ adapter })
    mockRequestFail({ errMsg: 'request:fail' })

    await bareInstance.get('').catch(() => {})

    const sent = vi.mocked(uni.request).mock.calls.at(-1)![0]
    expect(sent.url).toBe('')
  })

  it('passes config.files to uni.uploadFile', async () => {
    await instance.upload('https://example.com/upload', undefined, {
      files: [
        { name: 'f', uri: '/tmp/x' },
      ],
    })

    const sent = vi.mocked(uni.uploadFile).mock.calls.at(-1)![0]
    expect(sent.files).toEqual([
      { name: 'f', uri: '/tmp/x' },
    ])
  })

  it('treats config.file as the upload file', async () => {
    const file = new File(['hi'], 'a.txt')
    await instance.upload('https://example.com/upload', undefined, { file })

    const sent = vi.mocked(uni.uploadFile).mock.calls.at(-1)![0]
    expect(sent.files).toEqual([
      { name: undefined, file },
    ])
  })

  it('passes config.filePath to uni.uploadFile', async () => {
    await instance.upload('https://example.com/upload', undefined, { filePath: '/tmp/f' })

    const sent = vi.mocked(uni.uploadFile).mock.calls.at(-1)![0]
    expect(sent.filePath).toBe('/tmp/f')
    expect(sent.files).toBeUndefined()
  })

  it('calls the config onHeadersReceived listener with the response headers', async () => {
    // 将 config.onHeadersReceived 注册到任务对象的 onHeadersReceived。
    const listener = vi.fn()
    const onHeadersReceived = vi.fn((callback: (result: unknown) => void) => {
      callback({
        header: { 'x-a': '1' },
        statusCode: 200,
      })
    })
    vi.mocked(uni.request).mockImplementationOnce(((options: UniApp.RequestOptions) => {
      setTimeout(() => options.success?.({
        statusCode: 200,
        data: 'ok',
        header: {},
        errMsg: 'request:ok',
        cookies: [],
      }))
      return {
        abort: vi.fn(),
        offHeadersReceived: vi.fn(),
        onHeadersReceived,
      } as unknown as UniNamespace.RequestTask
    }) as unknown as typeof uni.request)

    await instance.get('/get', { onHeadersReceived: listener })

    expect(listener).toHaveBeenCalledWith({
      header: { 'x-a': '1' },
      statusCode: 200,
    })
  })

  it('forwards name, strips Content-Type, handles plain objects, and preserves upload response headers', async () => {
    vi.mocked(uni.uploadFile).mockImplementationOnce(((options: UniApp.UploadFileOption) => {
      setTimeout(() => options.success?.({
        statusCode: 200,
        errMsg: 'uploadFile:ok',
        data: 'ok',
        header: { 'x-upload': 'yes' },
      }))
      return {
        abort: vi.fn(),
        offHeadersReceived: vi.fn(),
        onHeadersReceived: vi.fn(),
        onProgressUpdate: vi.fn(),
        offProgressUpdate: vi.fn(),
      } as unknown as UniNamespace.UploadTask
    }) as unknown as typeof uni.uploadFile)

    const response = await instance.upload(
      'https://example.com/upload',
      { tag: 'v1' },
      {
        filePath: '/tmp/avatar.png',
        name: 'avatar',
        headers: { 'x-custom': '1' },
      },
    )

    const sent = vi.mocked(uni.uploadFile).mock.calls.at(-1)![0]
    expect(sent.name).toBe('avatar')
    expect(sent.filePath).toBe('/tmp/avatar.png')
    expect(sent.formData).toEqual({ tag: 'v1' })
    expect(sent.header).not.toHaveProperty('Content-Type')
    expect(sent.header).not.toHaveProperty('content-type')
    expect(sent.header['x-custom']).toBe('1')
    expect(response.headers['x-upload']).toBe('yes')

    vi.mocked(uni.uploadFile).mockImplementationOnce(((options: UniApp.UploadFileOption) => {
      setTimeout(() => options.success?.({ statusCode: 200, errMsg: 'OK', data: 'ok' }))
      return {
        abort: vi.fn(),
        offHeadersReceived: vi.fn(),
        onHeadersReceived: vi.fn(),
        onProgressUpdate: vi.fn(),
        offProgressUpdate: vi.fn(),
      } as unknown as UniNamespace.UploadTask
    }) as unknown as typeof uni.uploadFile)

    await instance.upload(
      'https://example.com/upload',
      undefined,
      {
        filePath: '/tmp/avatar.png',
        headers: { 'Content-Type': 'multipart/form-data' },
      },
    )
    const sentMultipart = vi.mocked(uni.uploadFile).mock.calls.at(-1)![0]
    expect(sentMultipart.header).not.toHaveProperty('Content-Type')
    expect(sentMultipart.header).not.toHaveProperty('content-type')
  })

  it('ignores non-object JSON strings and accepts raw plain objects for upload formData', async () => {
    vi.mocked(uni.uploadFile).mockImplementationOnce(((options: UniApp.UploadFileOption) => {
      setTimeout(() => options.success?.({ statusCode: 200, errMsg: 'OK', data: 'ok' }))
      return {
        abort: vi.fn(),
        offHeadersReceived: vi.fn(),
        onHeadersReceived: vi.fn(),
        onProgressUpdate: vi.fn(),
        offProgressUpdate: vi.fn(),
      } as unknown as UniNamespace.UploadTask
    }) as unknown as typeof uni.uploadFile)

    await instance.upload('https://example.com/upload', '123', { filePath: '/tmp/a' })
    expect(vi.mocked(uni.uploadFile).mock.calls.at(-1)![0].formData).toEqual({})

    vi.mocked(uni.uploadFile).mockImplementationOnce(((options: UniApp.UploadFileOption) => {
      setTimeout(() => options.success?.({ statusCode: 200, errMsg: 'OK', data: 'ok' }))
      return {
        abort: vi.fn(),
        offHeadersReceived: vi.fn(),
        onHeadersReceived: vi.fn(),
        onProgressUpdate: vi.fn(),
        offProgressUpdate: vi.fn(),
      } as unknown as UniNamespace.UploadTask
    }) as unknown as typeof uni.uploadFile)

    await instance.upload(
      'https://example.com/upload',
      { field: 'value' },
      { filePath: '/tmp/a', transformRequest: [] },
    )
    expect(vi.mocked(uni.uploadFile).mock.calls.at(-1)![0].formData).toEqual({ field: 'value' })
  })

  it('forwards download filePath and falls back to result.filePath', async () => {
    vi.mocked(uni.downloadFile).mockImplementationOnce(((options: UniApp.DownloadFileOption) => {
      setTimeout(() => options.success?.({
        statusCode: 200,
        errMsg: 'downloadFile:ok',
        tempFilePath: '',
        filePath: '/saved/file.pdf',
      } as unknown as UniApp.DownloadSuccessData))
      return {
        abort: vi.fn(),
        offHeadersReceived: vi.fn(),
        onHeadersReceived: vi.fn(),
        onProgressUpdate: vi.fn(),
        offProgressUpdate: vi.fn(),
      } as unknown as UniNamespace.DownloadTask
    }) as unknown as typeof uni.downloadFile)

    const response = await instance.download('https://example.com/download', {
      filePath: '/saved/file.pdf',
    })

    expect(vi.mocked(uni.downloadFile).mock.calls.at(-1)![0].filePath).toBe('/saved/file.pdf')
    expect(response.data).toBe('/saved/file.pdf')
  })

  it('ignores unimplemented onHeadersReceived stubs without breaking download or upload', async () => {
    vi.mocked(uni.downloadFile).mockImplementationOnce(((options: UniApp.DownloadFileOption) => {
      setTimeout(() => options.success?.({
        statusCode: 200,
        errMsg: 'downloadFile:ok',
        tempFilePath: '/tmp/a',
      }))
      return {
        abort: vi.fn(),
        offHeadersReceived: vi.fn(),
        onHeadersReceived: () => {
          throw new Error('Method not implemented.')
        },
        onProgressUpdate: vi.fn(),
        offProgressUpdate: vi.fn(),
      } as unknown as UniNamespace.DownloadTask
    }) as unknown as typeof uni.downloadFile)

    const response = await instance.download('https://example.com/download', {
      onHeadersReceived: () => {},
    })
    expect(response.status).toBe(200)
  })

  it('normalizes DingTalk array headers on success and fail without mutating input', async () => {
    const rawHeader = [
      { 'x-a': '1' },
      { 'x-b': '2' },
    ]
    vi.mocked(uni.request).mockImplementationOnce(((options: UniApp.RequestOptions) => {
      setTimeout(() => options.success?.({
        statusCode: 200,
        data: 'ok',
        header: rawHeader,
        errMsg: 'request:ok',
        cookies: [],
      }))
      return {
        abort: vi.fn(),
        offHeadersReceived: vi.fn(),
        onHeadersReceived: vi.fn(),
      } as unknown as UniNamespace.RequestTask
    }) as unknown as typeof uni.request)

    const response = await instance.get('/get')
    expect(response.headers['x-a']).toBe('1')
    expect(response.headers['x-b']).toBe('2')
    expect(Array.isArray(rawHeader)).toBe(true)

    mockRequestFail({
      errMsg: 'request:fail http status error',
      statusCode: 500,
      header: [
        { 'x-err': 'boom' },
      ],
    })
    const error = await instance.get('/fail-array-header').catch(e => e)
    expect(error.response.status).toBe(500)
    expect(error.response.headers['x-err']).toBe('boom')
  })

  it('does not mutate config.headers with derived Basic Authorization header', async () => {
    const headers = new axios.AxiosHeaders({ 'x-test': '1' })
    vi.mocked(uni.request).mockImplementationOnce(((options: UniApp.RequestOptions) => {
      setTimeout(() => options.success?.({
        statusCode: 200,
        data: 'ok',
        header: {},
        errMsg: 'request:ok',
        cookies: [],
      }))
      return {
        abort: vi.fn(),
        offHeadersReceived: vi.fn(),
        onHeadersReceived: vi.fn(),
      } as unknown as UniNamespace.RequestTask
    }) as unknown as typeof uni.request)

    const response = await instance.get('/get', {
      headers,
      auth: { username: 'u', password: 'p' },
    })

    expect(vi.mocked(uni.request).mock.calls.at(-1)![0].header.Authorization).toBe(`Basic ${btoa('u:p')}`)
    expect(response.config.headers.has('Authorization')).toBe(false)
    expect(headers.has('Authorization')).toBe(false)
  })

  it('rejects negative timeout before calling uni.request', async () => {
    vi.mocked(uni.request).mockClear()
    const error = await instance.get('/get', {
      timeout: -1,
      timeoutErrorMessage: 'deadline passed',
    }).catch(e => e)

    expect(error.code).toBe('ETIMEDOUT')
    expect(error.message).toBe('deadline passed')
    expect(uni.request).not.toHaveBeenCalled()
  })

  it('rejects custom env.FormData instances on the uni.request path', async () => {
    class MiniFormData {
      append() {}
    }
    vi.mocked(uni.request).mockClear()
    const error = await instance.postForm('/post', { a: '1' }, {
      env: { FormData: MiniFormData },
    }).catch(e => e)

    expect(error.code).toBe('ERR_NOT_SUPPORT')
    expect(uni.request).not.toHaveBeenCalled()
  })

  it('keeps explicit url, method, and data arguments on download/upload helpers', async () => {
    vi.mocked(uni.downloadFile).mockImplementationOnce(((options: UniApp.DownloadFileOption) => {
      setTimeout(() => options.success?.({
        statusCode: 200,
        errMsg: 'OK',
        tempFilePath: '/tmp/a',
      }))
      return {
        abort: vi.fn(),
        offHeadersReceived: vi.fn(),
        onHeadersReceived: vi.fn(),
        onProgressUpdate: vi.fn(),
        offProgressUpdate: vi.fn(),
      } as unknown as UniNamespace.DownloadTask
    }) as unknown as typeof uni.downloadFile)

    await instance.download('/a', { method: 'get', url: '/b' })
    expect(vi.mocked(uni.downloadFile).mock.calls.at(-1)![0].url).toBe('https://example.com/a')

    const form = new FormData()
    form.append('k', 'v')
    vi.mocked(uni.uploadFile).mockImplementationOnce(((options: UniApp.UploadFileOption) => {
      setTimeout(() => options.success?.({ statusCode: 200, errMsg: 'OK', data: 'ok' }))
      return {
        abort: vi.fn(),
        offHeadersReceived: vi.fn(),
        onHeadersReceived: vi.fn(),
        onProgressUpdate: vi.fn(),
        offProgressUpdate: vi.fn(),
      } as unknown as UniNamespace.UploadTask
    }) as unknown as typeof uni.uploadFile)

    await instance.upload('/a', form, { url: '/b', data: undefined })
    const sent = vi.mocked(uni.uploadFile).mock.calls.at(-1)![0]
    expect(sent.url).toBe('https://example.com/a')
    expect(sent.formData).toEqual({ k: 'v' })
  })
})
