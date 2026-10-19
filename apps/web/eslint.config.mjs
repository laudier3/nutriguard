// ESLint 9 (flat config) — Web Next.js
//
// eslint-config-next ainda é legacy config; o FlatCompat traduz para o
// formato flat do ESLint 9. Substitui o `next lint` (deprecated, removido
// no Next 16) — `npm run lint` roda `eslint .` direto.
import { dirname } from 'path';
import { fileURLToPath } from 'url';
import { FlatCompat } from '@eslint/eslintrc';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const compat = new FlatCompat({ baseDirectory: __dirname });

const eslintConfig = [
  {
    ignores: [
      '.next/**',
      'node_modules/**',
      'out/**',
      'coverage/**',
      'public/sw.js',
      'public/**/*.map',
      // gerado pelo Next (typedRoutes) — o triple-slash reference é dele
      'next-env.d.ts',
    ],
  },
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
  {
    // Dívida legada: o código nunca passou por lint e acumulou centenas de
    // `any`. Fica como warning (visível, não bloqueante) até a dívida ser
    // paga — erros reais (regras de hooks, SSR, vars não usadas) continuam
    // bloqueando o CI.
    rules: {
      '@typescript-eslint/no-explicit-any': 'warn',
    },
  },
];

export default eslintConfig;
