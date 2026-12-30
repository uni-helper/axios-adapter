import process from 'node:process'
import { isPackageExists } from 'local-pkg'
import { createUnplugin } from 'unplugin'

// 仅在小程序构建（UNI_PLATFORM 包含 mp）中启用。
// 将 form-data/lib/browser.js 中的 window 替换为 globalThis。
// 仅在安装了对应 polyfill 时替换 axios 内部的 FormData 和 Blob。
// 未安装时保留 axios 1.22 的 null 回退，避免注入空构造器。
export const unplugin = createUnplugin(() => {
  const hasFormDataPolyfill = isPackageExists('miniprogram-formdata')
  const hasBlobPolyfill = isPackageExists('miniprogram-blob')
  return {
    name: 'unplugin-uni-axios-adapter',
    enforce: 'pre',
    transform(code, id) {
      if (process.env.UNI_PLATFORM?.includes('mp')) {
        // 将反斜杠转为正斜杠，兼容 Windows 构建路径。
        const normalizedId = id.replace(/\\/g, '/')
        // form-data/lib/browser.js 引用了 window。小程序没有 window。
        if (normalizedId.includes('/form-data/lib/browser.js')) {
          return {
            code: code.replace('window', 'globalThis'),
          }
        }
        // 仅在已安装 miniprogram-formdata 时替换 axios 的 FormData 模块。
        if (hasFormDataPolyfill && normalizedId.includes('/axios/lib/platform/browser/classes/FormData.js')) {
          return {
            code: 'import FormData from \'miniprogram-formdata\';\nexport default FormData;',
          }
        }
        // 仅在已安装 miniprogram-blob 时替换 axios 的 Blob 模块。
        if (hasBlobPolyfill && normalizedId.includes('/axios/lib/platform/browser/classes/Blob.js')) {
          return {
            code: 'import Blob from \'miniprogram-blob\';\nexport default Blob;',
          }
        }
      }
    },
  }
})
