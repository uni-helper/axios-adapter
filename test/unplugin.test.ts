import process from 'node:process'
import { afterEach, describe, expect, it } from 'vitest'
import { unplugin } from '../src/unplugin'

// 插件的唯一契约是这些路径字符串。axios 或 form-data 改路径后，polyfill 会静默失效。
// unplugin 的 raw 返回联合类型；这里只取工厂返回的 transform 钩子。
const resolved = unplugin.raw(undefined, { framework: 'vite' }) as unknown as {
  transform: (code: string, id: string) => { code: string } | undefined
}
const transform = resolved.transform

const savedPlatform = process.env.UNI_PLATFORM

afterEach(() => {
  if (savedPlatform === undefined)
    delete process.env.UNI_PLATFORM
  else
    process.env.UNI_PLATFORM = savedPlatform
})

describe('unplugin transform', () => {
  it('replaces the mini-program FormData class', () => {
    process.env.UNI_PLATFORM = 'mp-weixin'
    const result = transform(
      'export default FormData;',
      '/app/node_modules/axios/lib/platform/browser/classes/FormData.js',
    )
    expect(result?.code.trimEnd().endsWith('export default FormData;')).toBe(true)
  })

  it('replaces the mini-program Blob class', () => {
    process.env.UNI_PLATFORM = 'mp-weixin'
    const result = transform(
      'export default Blob;',
      '/app/node_modules/axios/lib/platform/browser/classes/Blob.js',
    )
    expect(result?.code.trimEnd().endsWith('export default Blob;')).toBe(true)
  })

  it('swaps window for globalThis in form-data', () => {
    process.env.UNI_PLATFORM = 'mp-weixin'
    const result = transform(
      'module.exports = typeof self === \'object\' ? self.FormData : window.FormData;',
      '/app/node_modules/form-data/lib/browser.js',
    )
    expect(result?.code).toContain('globalThis.FormData')
    expect(result?.code).not.toContain('window.FormData')
  })

  it('does nothing outside mini-program builds', () => {
    process.env.UNI_PLATFORM = 'h5'
    expect(transform('export default FormData;', '/app/node_modules/axios/lib/platform/browser/classes/FormData.js')).toBeUndefined()
  })

  it('ignores unrelated modules', () => {
    process.env.UNI_PLATFORM = 'mp-weixin'
    expect(transform('export default 1;', '/app/src/main.ts')).toBeUndefined()
  })
})
