import { describe, expect, it } from 'vitest'
import { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { nextFootnoteNumber, sv_insertFootnote } from '@/components/shared/pEditorCommands'

function makeEditor(doc: string, anchor: number, head = anchor) {
  const parent = document.createElement('div')
  const state = EditorState.create({
    doc,
    selection: { anchor, head },
  })
  return new EditorView({ state, parent })
}

describe('footnote editor command', () => {
  it('picks the next numeric footnote index from both standard and shorthand markers', () => {
    expect(nextFootnoteNumber('无脚注正文')).toBe(1)
    expect(nextFootnoteNumber('第一句[^1]，第二句[^4]\n\n[^1]: a\n[^4]: b')).toBe(5)
    expect(nextFootnoteNumber('旧格式\n^2: 说明')).toBe(3)
  })

  it('inserts an inline marker in the middle and appends a selected definition at the end', () => {
    const view = makeEditor('正文第一句。下一句。', 6)
    sv_insertFootnote(view)

    expect(view.state.doc.toString()).toBe('正文第一句。[^1]下一句。\n\n[^1]: 参考文献或注释')
    const { from, to } = view.state.selection.main
    expect(view.state.sliceDoc(from, to)).toBe('参考文献或注释')
    view.destroy()
  })

  it('preserves selected text and stacks consecutive footnote definitions with single newline', () => {
    const view = makeEditor('引文A。引文B。\n\n[^1]: 来源一', 7, 7)
    sv_insertFootnote(view)

    expect(view.state.doc.toString()).toBe('引文A。引文B[^2]。\n\n[^1]: 来源一\n[^2]: 参考文献或注释')
    const { from, to } = view.state.selection.main
    expect(view.state.sliceDoc(from, to)).toBe('参考文献或注释')
    view.destroy()
  })

  it('merges cleanly when inserting at document end or replacing a slash command range', () => {
    const endView = makeEditor('结尾', 2)
    sv_insertFootnote(endView)
    expect(endView.state.doc.toString()).toBe('结尾[^1]\n\n[^1]: 参考文献或注释')
    endView.destroy()

    const slashView = makeEditor('前面/ref后面', 2, 6)
    sv_insertFootnote(slashView, 2, 6)
    expect(slashView.state.doc.toString()).toBe('前面[^1]后面\n\n[^1]: 参考文献或注释')
    slashView.destroy()
  })
})
