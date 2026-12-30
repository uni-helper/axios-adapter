import { unplugin } from './unplugin'

// 使用内联结构类型，防止 dist/webpack.d.ts 泄露未导入的 WebpackPluginInstance。
// 不要额外导出接口，以保持 .d.cts 输出 export = 匹配 CJS 产物。
const webpackPlugin = unplugin.webpack as (options?: unknown) => {
  apply: (compiler: any) => void
}

export default webpackPlugin
