// Lint: React's rules of hooks, on top of the strict TypeScript checks (`tsc --noEmit`). Run with
// `npm run lint`, or everything at once with `npm run check`.
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';

export default [
  { ignores: ['dist/**', 'node_modules/**'] },
  {
    files: ['src/**/*.{ts,tsx}', 'tests/**/*.ts'],
    languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
    plugins: { 'react-hooks': reactHooks },
    rules: { ...(reactHooks.configs['recommended-latest']?.rules ?? reactHooks.configs.recommended.rules) },
  },
];
