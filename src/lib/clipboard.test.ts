import { afterEach, describe, expect, it, vi } from 'vitest'
import { copyText } from './clipboard'

afterEach(() => vi.unstubAllGlobals())

const refuse = () => vi.stubGlobal('navigator', { clipboard: { writeText: () => Promise.reject(new Error('denied')) } })

describe('copyText', () => {
  it('uses the async clipboard', async () => {
    const writeText = vi.fn(() => Promise.resolve())
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    expect(await copyText('hi')).toBe(true)
    expect(writeText).toHaveBeenCalledWith('hi')
  })

  it('falls back to a temporary textarea, which is removed again', async () => {
    refuse()
    const ta = { value: '', style: {}, setAttribute: vi.fn(), select: vi.fn(), remove: vi.fn() }
    vi.stubGlobal('document', { createElement: () => ta, body: { appendChild: vi.fn() }, execCommand: () => true })
    expect(await copyText('hi')).toBe(true)
    expect(ta.value).toBe('hi')
    expect(ta.remove).toHaveBeenCalled()
  })

  it('cleans up and gives focus back when the fallback throws', async () => {
    refuse()
    const ta = { value: '', style: {}, setAttribute: vi.fn(), select: vi.fn(), remove: vi.fn() }
    const button = { focus: vi.fn() }
    vi.stubGlobal('document', { activeElement: button, createElement: () => ta, body: { appendChild: vi.fn() }, execCommand: () => { throw new Error('no') } })
    expect(await copyText('hi')).toBe(false)
    expect(ta.remove).toHaveBeenCalled()
    expect(button.focus).toHaveBeenCalled()
  })

  it('reports failure when both are refused', async () => {
    refuse()
    vi.stubGlobal('document', { createElement: () => { throw new Error('no') } })
    expect(await copyText('hi')).toBe(false)
  })
})
