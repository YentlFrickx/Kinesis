import { afterEach, expect, it, vi } from 'vitest'
import { go } from './router'

afterEach(() => vi.unstubAllGlobals())

it('go() changes the hash and starts the page at the top', () => {
  const scrollTo = vi.fn()
  vi.stubGlobal('location', { hash: '#/library' })
  vi.stubGlobal('window', { scrollTo })
  go('/history')
  expect(location.hash).toBe('/history')
  expect(scrollTo).toHaveBeenCalledWith(0, 0)
})
