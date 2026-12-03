// 在 @dcloudio/uni-app-x 类型包下检查本仓库源码与类型测试。
// 该包发布的 types/ 含源码文件，缺少 UTS/Vue 编译期全局，tsc 会报第三方错误；
// 这里只让「本仓库文件」的错误决定退出码。
import { spawnSync } from 'node:child_process'
import process from 'node:process'

const result = spawnSync('npx', ['tsc', '-p', 'tsconfig.uni-app-x.json'], {
  encoding: 'utf8',
  shell: process.platform === 'win32',
})

const lines = `${result.stdout ?? ''}${result.stderr ?? ''}`
  .split('\n')
  .filter(line => line.includes('error TS'))
  .filter(line => !line.includes('node_modules/@dcloudio/uni-app-x/'))
  .filter(line => !line.includes('node_modules/.pnpm/@dcloudio+uni-app-x@'))

if (lines.length > 0) {
  console.error(lines.join('\n'))
  process.exit(1)
}
console.log('uni-app-x typecheck: no errors in this package')
