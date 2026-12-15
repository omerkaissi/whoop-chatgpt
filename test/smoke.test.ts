import { expect, test } from 'vitest';
import { FOUNDATION_READY } from '../src/index.js';

test('the repository foundation is available', () => {
  expect(FOUNDATION_READY).toBe(true);
});
