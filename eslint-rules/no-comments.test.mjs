import { Linter } from 'eslint'
import { describe, expect, it } from 'vitest'
import noComments from './no-comments.mjs'

const lint = (code, baseline = {}, file = 'src/lib/a.js') =>
  new Linter({ cwd: '/repo' }).verify(
    code,
    [{
      linterOptions: { reportUnusedDisableDirectives: 'off' },
      plugins: { local: { rules: { 'no-comments': noComments } } },
      rules: { 'local/no-comments': ['error', { baseline }] },
    }],
    { filename: `/repo/${file}` },
  )

describe('no-comments', () => {
  it('reports a comment in a file the baseline does not list', () => {
    const messages = lint('// adds one\nexport const inc = (n) => n + 1\n')
    expect(messages).toHaveLength(1)
    expect(messages[0].line).toBe(1)
  })

  it('reports block and trailing comments too', () => {
    expect(lint('/** doc */\nexport const a = 1 // why\n')).toHaveLength(2)
  })

  it('leaves tool directives alone', () => {
    const code = [
      '/// <reference types="vite/client" />',
      '// eslint-disable-next-line no-unused-vars',
      'const unused = 1',
      '/* eslint-enable */',
      'const lazy = import(/* @vite-ignore */ "./x.js")',
      'export const pure = /* #__PURE__ */ Symbol()',
    ].join('\n')
    expect(lint(code)).toEqual([])
  })

  it('lets a file keep as many comments as its baseline allows', () => {
    expect(lint('// one\n// two\nexport {}\n', { 'src/lib/a.js': 2 })).toEqual([])
  })

  it('reports a file that has more comments than its baseline allows', () => {
    const messages = lint('// one\n// two\n// three\nexport {}\n', { 'src/lib/a.js': 2 })
    expect(messages).toHaveLength(1)
    expect(messages[0].message).toMatch(/3 comments.*allows 2/)
  })

  it('asks for the baseline to be tightened once a file has fewer comments', () => {
    const messages = lint('// one\nexport {}\n', { 'src/lib/a.js': 2 })
    expect(messages).toHaveLength(1)
    expect(messages[0].message).toMatch(/npm run lint:comments-baseline/)
  })
})
