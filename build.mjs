// 把 src/client/ 下的源码拼进 factory 作用域，再用 esbuild 转译成单文件 lib/client.js。
//
// 为什么不是 esbuild 的模块打包：这些模块共用同一个闭包作用域（比如 NextLine 与
// updateRound 互相引用），拆成 ES module 会把作用域切碎、给运行时增加一次绑定开销。
// 因此这里做「按职责拆文件、按固定顺序拼接」，最后由 esbuild 负责语法转译与目标降级，
// 产物仍是宿主认识的单文件，`window.__ModuleLoader__.load` 外壳与打包替换标记都保持原样。
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { transformSync } from 'esbuild'

const root = dirname(fileURLToPath(import.meta.url))
const order = ['overlay.js', 'redaction.js', 'judge.js', 'stats-db.js', 'sharing.js', 'stats-panel.js']

const body = order
  .map((name) => readFileSync(join(root, 'src', 'client', name), 'utf8').trimEnd())
  .join('\n\n')

const shell = readFileSync(join(root, 'src', 'client', 'index.js'), 'utf8')
if (!shell.includes('/* @saynext-snippets */')) throw new Error('src/client/index.js 缺少拼接标记')

const source = shell.replace('/* @saynext-snippets */', body)
const result = transformSync(source, { loader: 'js', format: 'esm', target: 'es2020', legalComments: 'inline', charset: 'utf8' })
if (result.warnings.length > 0) {
  for (const warning of result.warnings) console.warn(`warning: ${warning.text}`)
}
// esbuild 会把夹在常量两侧的注释挪到独立行，而 package-feedback.mjs 依赖
// `/* saynext-feedback-target */ {...} /* end-... */` 在同一行。这里统一重写成单行。
const target = JSON.parse(readFileSync(join(root, 'feedback-target.json'), 'utf8'))
const marker = `const feedbackTarget = /* saynext-feedback-target */ ${JSON.stringify(target)} /* end-saynext-feedback-target */;`
const declaration = /const feedbackTarget = [\s\S]*?;\n/
if (!declaration.test(result.code)) throw new Error('构建产物里找不到 feedbackTarget 声明')
const code = result.code.replace(declaration, marker + '\n')
writeFileSync(join(root, 'lib', 'client.js'), code)
console.log(`lib/client.js: ${code.split('\n').length} 行`)
