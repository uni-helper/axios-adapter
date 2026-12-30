import process from 'node:process'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { unplugin } from '../src/unplugin'

const isPackageExistsMock = vi.hoisted(() => vi.fn(() => false))
vi.mock('local-pkg', () => ({
  isPackageExists: isPackageExistsMock,
}))

// 插件的唯一契约是这些路径字符串。axios 或 form-data 改路径后，polyfill 会静默失效。
// unplugin 的 raw 返回联合类型；这里只取工厂返回的 transform 钩子。
function createTransform() {
  const resolved = unplugin.raw(undefined, { framework: 'vite' }) as unknown as {
    transform: (code: string, id: string) => { code: string } | undefined
  }
  return resolved.transform
}

const savedPlatform = process.env.UNI_PLATFORM

afterEach(() => {
  isPackageExistsMock.mockReturnValue(false)
  if (savedPlatform === undefined)
    delete process.env.UNI_PLATFORM
  else
    process.env.UNI_PLATFORM = savedPlatform
})

describe('unplugin transform', () => {
  it('leaves FormData and Blob untouched when polyfills are not installed', () => {
    process.env.UNI_PLATFORM = 'mp-weixin'
    isPackageExistsMock.mockReturnValue(false)
    const transform = createTransform()
    expect(transform(
      'export default typeof FormData !== \'undefined\' ? FormData : null;',
      '/app/node_modules/axios/lib/platform/browser/classes/FormData.js',
    )).toBeUndefined()
    expect(transform(
      'export default typeof Blob !== \'undefined\' ? Blob : null;',
      '/app/node_modules/axios/lib/platform/browser/classes/Blob.js',
    )).toBeUndefined()
  })

  it('replaces the mini-program FormData class when polyfill is installed', () => {
    process.env.UNI_PLATFORM = 'mp-weixin'
    isPackageExistsMock.mockReturnValue(true)
    const transform = createTransform()
    const result = transform(
      'export default FormData;',
      '/app/node_modules/axios/lib/platform/browser/classes/FormData.js',
    )
    expect(result?.code).toBe('import FormData from \'miniprogram-formdata\';\nexport default FormData;')
  })

  it('replaces the mini-program Blob class when polyfill is installed', () => {
    process.env.UNI_PLATFORM = 'mp-weixin'
    isPackageExistsMock.mockReturnValue(true)
    const transform = createTransform()
    const result = transform(
      'export default Blob;',
      '/app/node_modules/axios/lib/platform/browser/classes/Blob.js',
    )
    expect(result?.code).toBe('import Blob from \'miniprogram-blob\';\nexport default Blob;')
  })

  it('swaps window for globalThis in form-data', () => {
    process.env.UNI_PLATFORM = 'mp-weixin'
    const transform = createTransform()
    const result = transform(
      'module.exports = typeof self === \'object\' ? self.FormData : window.FormData;',
      '/app/node_modules/form-data/lib/browser.js',
    )
    expect(result?.code).toContain('globalThis.FormData')
    expect(result?.code).not.toContain('window.FormData')
  })

  it('matches Windows backslash module paths', () => {
    process.env.UNI_PLATFORM = 'mp-weixin'
    isPackageExistsMock.mockReturnValue(true)
    const transform = createTransform()

    expect(transform(
      'module.exports = typeof self === \'object\' ? self.FormData : window.FormData;',
      'C:\\app\\node_modules\\form-data\\lib\\browser.js',
    )?.code).toContain('globalThis.FormData')

    expect(transform(
      'export default FormData;',
      'C:\\app\\node_modules\\axios\\lib\\platform\\browser\\classes\\FormData.js',
    )?.code).toContain('miniprogram-formdata')

    expect(transform(
      'export default Blob;',
      'C:\\app\\node_modules\\axios\\lib\\platform\\browser\\classes\\Blob.js',
    )?.code).toContain('miniprogram-blob')
  })

  it('does nothing outside mini-program builds', () => {
    process.env.UNI_PLATFORM = 'h5'
    isPackageExistsMock.mockReturnValue(true)
    const transform = createTransform()
    expect(transform('export default FormData;', '/app/node_modules/axios/lib/platform/browser/classes/FormData.js')).toBeUndefined()
  })

  it('ignores unrelated modules', () => {
    process.env.UNI_PLATFORM = 'mp-weixin'
    const transform = createTransform()
    expect(transform('export default 1;', '/app/src/main.ts')).toBeUndefined()
  })
})
