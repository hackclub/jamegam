import { test, expect } from 'bun:test';
import sizes from '../src/lib/prize-sizes.json';
import { readSizes } from './prize-sizes.mjs';

// failing? run: node scripts/prize-sizes.mjs
test('prize-sizes.json matches the art', () => {
  expect(sizes).toEqual(readSizes());
});
