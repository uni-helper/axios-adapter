import type { AxiosResponse, InternalAxiosRequestConfig } from 'axios'
import type { Method } from '../types'
import { AxiosHeaders } from 'axios'
// @ts-expect-error ignore
import settle from 'axios/unsafe/core/settle.js'
import {
  createNegativeTimeoutError,
  normalizeUniHeaders,
  progressEventReducer,
  readUniResult,
  resolveUniAppRequestOptions,
  subscribeHeaders,
  toAxiosError,
} from '../utils'
import OnCanceled from './onCanceled'

type UniUploadTask = UniNamespace.UploadTask
type UniUploadOptions = Parameters<Uni['uploadFile']>[0]
type UniUploadFile = NonNullable<UniUploadOptions['files']>[number]

// uni.uploadFile 只接收文件和表单字段。
// resolveUploadBody 将 FormData、File/Blob、JSON 字符串和普通对象拆分为 files 与 formData。
// 必须传 files 而非 file：uni-h5 只接受 files 或 filePath，只传 file 会报 "file error"。
// 小程序和 App 端请通过 config.filePath 传入本地文件路径。
interface UploadBody {
  files?: { name?: string, file?: Blob }[]
  formData: Record<string, unknown>
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

// 移除 Content-Type。axios 默认的 application/json 或缺少 boundary 的
// multipart/form-data 会覆盖 uni.uploadFile 生成的 boundary。
function stripContentType(headers: unknown): Record<string, unknown> {
  if (!headers || typeof headers !== 'object')
    return {}
  const source = headers as Record<string, unknown>
  const cleaned: Record<string, unknown> = {}
  for (const key of Object.keys(source)) {
    if (key.toLowerCase() !== 'content-type')
      cleaned[key] = source[key]
  }
  return cleaned
}

function resolveUploadBody(data: unknown, name: string | null | undefined): UploadBody {
  // uni.uploadFile 的 name 不接受 null，转换为 undefined。
  name ??= undefined
  if (typeof FormData !== 'undefined' && data instanceof FormData) {
    const formData: Record<string, unknown> = {}
    // 保留所有文件字段。uni.uploadFile 的 files 是数组，覆盖会丢失文件。
    const files: { name?: string, file: Blob }[] = []
    data.forEach((value, key) => {
      if (typeof Blob !== 'undefined' && value instanceof Blob)
        files.push({ name: key ?? name, file: value })
      else
        formData[key] = value
    })
    return {
      files: files.length > 0
        ? files
        : undefined,
      formData,
    }
  }

  if (typeof Blob !== 'undefined' && data instanceof Blob) {
    return {
      files: [
        { name, file: data },
      ],
      formData: {},
    }
  }

  if (typeof data === 'string') {
    try {
      const parsed: unknown = JSON.parse(data)
      if (isPlainRecord(parsed)) {
        return {
          formData: parsed,
        }
      }
    }
    catch {}
  }

  if (isPlainRecord(data)) {
    return {
      formData: data,
    }
  }

  return {
    formData: {},
  }
}

const uniAppUpload: Method = (config) => {
  const timeoutError = createNegativeTimeoutError(config)
  if (timeoutError)
    return Promise.reject(timeoutError)

  return new Promise((resolve, reject) => {
    const requestOptions = resolveUniAppRequestOptions(config)
    const responseConfig = config as InternalAxiosRequestConfig

    const onCanceled = new OnCanceled(config)
    // config.file 表示单个文件，用途与 data 相同。
    const body = resolveUploadBody(config.data ?? config.file, config.name)

    // 先声明 settled 和 task，防止同步 fail 回调被吞掉而导致 Promise 挂起。
    let settled = false
    let task: UniUploadTask | undefined
    const uploadOptions: UniUploadOptions = {
      ...requestOptions,
      header: stripContentType(requestOptions.header),
      name: config.name ?? undefined,
      // 优先使用从 data 提取的文件列表。没有提取结果时使用 config.files。
      // uni 类型只声明了 File，但 uni-h5 的 files 分支也接受 Blob。
      files: (body.files ?? config.files) as UniUploadFile[] | undefined,
      filePath: config.filePath ?? undefined,
      formData: body.formData,
      success(result) {
        if (settled)
          return
        settled = true

        const response: AxiosResponse = {
          config: responseConfig,
          data: result.data,
          headers: new AxiosHeaders(normalizeUniHeaders(readUniResult(result).header)),
          status: result.statusCode,
          statusText: readUniResult(result).errMsg || 'OK',
          request: task,
        }
        settle(resolve, reject, response)
      },
      fail(error) {
        if (settled)
          return
        settled = true

        // 例如 'uploadFile:fail file error'，按前缀映射为 ERR_NETWORK。
        reject(toAxiosError(readUniResult(error), 'uploadFile', responseConfig, task))
      },
      complete() {
        onCanceled.unsubscribeAll()
      },
    }

    // 缺少 success 时，uni.uploadFile 的重载类型声明返回 Promise。
    // 运行时始终同步返回 UploadTask。
    task = uni.uploadFile(uploadOptions) as unknown as UniUploadTask
    if (settled)
      return

    // 同步失败时 task 可能为 undefined，注册进度回调前先检查函数存在。
    if (typeof config.onUploadProgress === 'function' && typeof task?.onProgressUpdate === 'function')
      task.onProgressUpdate(progressEventReducer(config.onUploadProgress, false))

    subscribeHeaders(task, config.onHeadersReceived)

    onCanceled.subscribe(task, reject, () => {
      settled = true
    })
  })
}

export default uniAppUpload
