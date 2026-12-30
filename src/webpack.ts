import { unplugin } from './unplugin'

// 使用自包含结构类型，避免构建产物 .d.ts 泄露未导入的 WebpackPluginInstance。
// 不额外导出接口，确保 .d.cts 保持 export = 形式以匹配 CJS 产物。
const webpackPlugin = unplugin.webpack as (options?: unknown) => {
  apply: (compiler: any) => void
}

export default webpackPlugin
