// ESLint 9 (flat config) — API NestJS
//
// Regras recomendadas de typescript-eslint, com o ruído típico de
// código NestJS desligado (any explícito em decorators/guards é comum).
// CI roda `npx eslint "{src,test}/**/*.ts"` sem --fix; o script local
// "lint" aplica correções automáticas.
import tseslint from '@typescript-eslint/eslint-plugin';
import tsParser from '@typescript-eslint/parser';

export default [
  {
    ignores: ['dist/**', 'node_modules/**', 'coverage/**'],
  },
  {
    files: ['**/*.ts'],
    languageOptions: {
      parser: tsParser,
      ecmaVersion: 2023,
      sourceType: 'module',
    },
    plugins: { '@typescript-eslint': tseslint },
    rules: {
      ...tseslint.configs.recommended.rules,
      // Ruído em código NestJS real
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-require-imports': 'off',
      '@typescript-eslint/ban-ts-comment': 'off',
      '@typescript-eslint/no-empty-object-type': 'off',
      'no-useless-escape': 'off',
      // Avisa (não bloqueia) sobre variáveis sem uso — variáveis com
      // prefixo _ são ignoradas (convenção de "intencionalmente não usado")
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
];
