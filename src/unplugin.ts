import process from 'node:process'
import { isPackageExists } from 'local-pkg'
import { createUnplugin } from 'unplugin'

// 构建插件：只在小程序（mp-*）环境生效，补上小程序缺少的 FormData/Blob。
// 做法：构建时替换 axios 内部的 FormData/Blob 引用，换成小程序 polyfill 或空实现。
// 同时把 form-data 库里的 `window` 换成 `globalThis`（小程序没有 window）。
export const unplugin = createUnplugin(() => {
  const hasFormDataPolyfill = isPackageExists('miniprogram-formdata')
  const hasBlobPolyfill = isPackageExists('miniprogram-blob')
  return {
    name: 'unplugin-uni-axios-adapter',
    enforce: 'pre',
    transform(code, id) {
      if (process.env.UNI_PLATFORM?.includes('mp')) {
        // form-data 库在 browser.js 中引用 window。小程序环境要换成 globalThis。
        if (id.includes('/form-data/lib/browser.js')) {
          return {
            code: code.replace('window', 'globalThis'),
          }
        }
        // 替换 axios 内部的 FormData 引用：有 polyfill 就用它，否则给空 class。
        if (id.includes('/axios/lib/platform/browser/classes/FormData.js')) {
          return {
            code: `${
              hasFormDataPolyfill
                ? 'import FormData from \'miniprogram-formdata\';'
                : 'class FormData {};'
            }\nexport default FormData;`,
          }
        }
        // 替换 axios 内部的 Blob 引用：有 polyfill 就用它，否则给空 class。
        if (id.includes('/axios/lib/platform/browser/classes/Blob.js')) {
          return {
            code: `${
              hasBlobPolyfill
                ? 'import Blob from \'miniprogram-blob\';'
                : 'class Blob {};'
            }\nexport default Blob;`,
          }
        }
      }
    },
  }
})
