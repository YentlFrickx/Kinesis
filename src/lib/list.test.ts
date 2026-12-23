import { expect, it } from 'vitest'
import { toggleIn } from './list'

it('toggleIn adds a missing value, removes a present one and leaves the input alone', () => {
  const list = ['a', 'b']
  expect(toggleIn(list, 'c')).toEqual(['a', 'b', 'c'])
  expect(toggleIn(list, 'a')).toEqual(['b'])
  expect(list).toEqual(['a', 'b'])
})
