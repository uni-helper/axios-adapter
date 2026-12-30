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

// uni.uploadFile 不接收 axios 风格的表单体。它要文件与普通表单字段。
// AxiosRequestConfig.data 可能是 FormData、File/Blob、JSON 字符串或普通对象。
// 这里统一拆成 uni 认识的 files/formData。
// 用 files 而不是 file：uni-h5 只认 files 或 filePath，只传 file 会以 "file error" 失败。
// 小程序与 App 只有文件路径，调用方要传 filePath。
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

// 移除 Content-Type，避免 axios 默认的 application/json 或缺少 boundary 的
// multipart/form-data 覆盖 uni.uploadFile 自动生成的 multipart boundary。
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
  // uni 的 name 不接受 null，统一收敛成 undefined。
  name ??= undefined
  if (typeof FormData !== 'undefined' && data instanceof FormData) {
    const formData: Record<string, unknown> = {}
    // 多个文件字段全部保留。uni 的 files 本来就是数组，覆盖会静默丢文件。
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
    // config.file 表示单个文件，含义与 data 相同。
    const body = resolveUploadBody(config.data ?? config.file, config.name)

    // 先声明 settled 与 task，避免 uni.uploadFile 同步触发 fail 时吞掉错误导致 Promise 挂起。
    let settled = false
    let task: UniUploadTask | undefined
    const uploadOptions: UniUploadOptions = {
      ...requestOptions,
      header: stripContentType(requestOptions.header),
      name: config.name ?? undefined,
      // data 拆出的文件优先。没有时用 config.files 传入的文件列表。
      // uni 的类型只写了 File，但 uni-h5 的 files 分支同时接受 Blob。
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

        // 例如 'uploadFile:fail file error'。按前缀归为网络错误。
        reject(toAxiosError(readUniResult(error), 'uploadFile', responseConfig, task))
      },
      complete() {
        onCanceled.unsubscribeAll()
      },
    }

    // 参数类型缺少 success 时，uni.uploadFile 的重载声明返回 Promise。
    // 运行时同步返回任务对象。这里按运行时行为取值。
    task = uni.uploadFile(uploadOptions) as unknown as UniUploadTask
    if (settled)
      return

    // 任务对象不一定提供进度回调（同步失败时可能返回 undefined），先检查再注册。
    if (typeof config.onUploadProgress === 'function' && typeof task?.onProgressUpdate === 'function')
      task.onProgressUpdate(progressEventReducer(config.onUploadProgress, false))

    subscribeHeaders(task, config.onHeadersReceived)

    onCanceled.subscribe(task, reject, () => {
      settled = true
    })
  })
}

export default uniAppUpload
