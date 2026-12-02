import path from 'node:path'

const DIRECTIVE =
  /^\s*(eslint-disable|eslint-enable|eslint\s|globals?\s|exported\s|@ts-expect-error|@ts-nocheck|@ts-check|@vite-ignore|[#@]__PURE__|[#@]__NO_SIDE_EFFECTS__|@jsx|c8 ignore|istanbul ignore|@vitest-environment)/

export function isDirective(comment) {
  if (comment.type === 'Shebang') return true
  if (comment.type === 'Line' && /^\/\s*<reference\s/.test(comment.value)) return true
  return DIRECTIVE.test(comment.value)
}

export function ratchetVerdict(count, allowed) {
  if (count > allowed) return 'over'
  if (count < allowed) return 'loose'
  return 'ok'
}

const COUNTS = Symbol.for('coachclawde.commentCounts')
export const commentCounts = (globalThis[COUNTS] ??= new Map())

export default {
  meta: {
    type: 'suggestion',
    docs: { description: 'Bans comments: the why goes in docs/adr/, shortcuts become issues (ADR 0001)' },
    schema: [{ type: 'object', properties: { baseline: { type: 'object' } }, additionalProperties: false }],
    messages: {
      comment: 'No comments: put the why in an ADR (docs/adr/), or file an issue for a shortcut. See ADR 0001.',
      over: '{{count}} comments, but the baseline allows {{allowed}}: delete the new ones (ADR 0001).',
      loose:
        '{{count}} comments left and the baseline still allows {{allowed}}: run `npm run lint:comments-baseline` to lock in the progress.',
    },
  },
  create(context) {
    const baseline = context.options[0]?.baseline ?? {}
    return {
      'Program:exit'(program) {
        const comments = context.sourceCode.getAllComments().filter((c) => !isDirective(c))
        const file = path.relative(context.cwd, context.filename).split(path.sep).join('/')
        commentCounts.set(file, comments.length)
        const allowed = baseline[file] ?? 0
        const data = { count: comments.length, allowed }
        switch (ratchetVerdict(comments.length, allowed)) {
          case 'over':
            if (allowed === 0) for (const c of comments) context.report({ loc: c.loc, messageId: 'comment' })
            else context.report({ loc: comments[0].loc, messageId: 'over', data })
            break
          case 'loose':
            context.report({ loc: program.loc.start, messageId: 'loose', data })
            break
        }
      },
    }
  },
}
