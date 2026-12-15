import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['coverage/**', 'dist/**', 'node_modules/**', '**/.wrangler/**'],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
);
