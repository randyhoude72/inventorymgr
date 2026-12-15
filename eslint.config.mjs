import js from '@eslint/js';
import eslintConfigPrettier from 'eslint-config-prettier';
import reactX from 'eslint-plugin-react-x';
import globals from 'globals';

export default [
  {
    ignores: ['build/**', 'node_modules/**', 'customizations.generic/**'],
  },
  {
    files: ['**/*.{js,jsx,mjs}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...globals.browser,
        ...globals.node,
      },
      parserOptions: {
        ecmaFeatures: {
          jsx: true,
        },
      },
    },
    plugins: {
      'react-x': reactX,
    },
    rules: {
      ...js.configs.recommended.rules,
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }],
      'react-x/rules-of-hooks': 'error',
      'react-x/exhaustive-deps': 'warn',
    },
  },
  eslintConfigPrettier,
];
