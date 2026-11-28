// @ts-check
const eslint = require('@eslint/js');
const tseslint = require('typescript-eslint');
const angular = require('angular-eslint');

/**
 * Flat ESLint configuration (ESLint 9) for the SpotGo Administration app.
 *
 * TypeScript files get the recommended typescript-eslint rules plus the
 * angular-eslint rules for components, templates and directives; HTML files
 * (external templates) are linted with the Angular template rules.
 *
 * Run with `npm run lint`.
 */
module.exports = tseslint.config(
  {
    ignores: [
      'dist/**',
      'coverage/**',
      'node_modules/**',
      '.angular/**',
      'eslint.config.js',
    ],
  },
  {
    files: ['**/*.ts'],
    extends: [
      eslint.configs.recommended,
      ...tseslint.configs.recommended,
      ...angular.configs.tsRecommended,
    ],
    processor: angular.processInlineTemplates,
    rules: {
      '@angular-eslint/directive-selector': [
        'error',
        {
          type: 'attribute',
          prefix: 'app',
          style: 'camelCase',
        },
      ],
      '@angular-eslint/component-selector': [
        'error',
        {
          type: 'element',
          prefix: 'app',
          style: 'kebab-case',
        },
      ],
      // The seeded mocks keep cleartext passwords on purpose (they emulate
      // the backend); the rule stays on for application code.
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    files: ['**/*.html'],
    // Template rules only: TypeScript rules (e.g. `ban-ts-comment`) crash when
    // they run over the HTML AST produced by the Angular template parser.
    extends: [...angular.configs.templateRecommended],
    rules: {},
  },
);
