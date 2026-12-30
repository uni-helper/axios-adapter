import process from 'node:process'
import { isPackageExists } from 'local-pkg'
import { createUnplugin } from 'unplugin'

// 构建插件：只在小程序（mp-*）环境生效，补上小程序缺少的 FormData/Blob。
// 做法：构建时仅在安装了对应小程序 polyfill 时替换 axios 内部的 FormData/Blob 引用；
// 未安装时保留 axios 1.22 自身的 null 回退，避免注入空构造器。
// 同时把 form-data 库里的 `window` 换成 `globalThis`（小程序没有 window）。
export const unplugin = createUnplugin(() => {
  const hasFormDataPolyfill = isPackageExists('miniprogram-formdata')
  const hasBlobPolyfill = isPackageExists('miniprogram-blob')
  return {
    name: 'unplugin-uni-axios-adapter',
    enforce: 'pre',
    transform(code, id) {
      if (process.env.UNI_PLATFORM?.includes('mp')) {
        // 统一斜杠，兼容 Windows 构建路径（如 Webpack / Vue CLI）。
        const normalizedId = id.replace(/\\/g, '/')
        // form-data 库在 browser.js 中引用 window。小程序环境要换成 globalThis。
        if (normalizedId.includes('/form-data/lib/browser.js')) {
          return {
            code: code.replace('window', 'globalThis'),
          }
        }
        // 仅在安装了 miniprogram-formdata 时替换 axios 内部的 FormData 引用。
        if (hasFormDataPolyfill && normalizedId.includes('/axios/lib/platform/browser/classes/FormData.js')) {
          return {
            code: 'import FormData from \'miniprogram-formdata\';\nexport default FormData;',
          }
        }
        // 仅在安装了 miniprogram-blob 时替换 axios 内部的 Blob 引用。
        if (hasBlobPolyfill && normalizedId.includes('/axios/lib/platform/browser/classes/Blob.js')) {
          return {
            code: 'import Blob from \'miniprogram-blob\';\nexport default Blob;',
          }
        }
      }
    },
  }
})
