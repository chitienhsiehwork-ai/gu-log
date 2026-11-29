import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import eslintPluginAstro from 'eslint-plugin-astro';
import eslintConfigPrettier from 'eslint-config-prettier';

export default [
  // Global ignores — the only place lint scope is defined (`pnpm run lint` is `eslint .`).
  // sqaa-api/ is a separate project outside CI.
  {
    // quality/coverage/ is the gitignored report a local Playwright run writes.
    ignores: ['dist/**', 'node_modules/**', '.astro/**', 'sqaa-api/**', 'quality/coverage/**'],
  },

  // Base JS recommended
  js.configs.recommended,

  // TypeScript recommended (spread array)
  ...tseslint.configs.recommended,

  // Astro recommended (spread array)
  ...eslintPluginAstro.configs.recommended,

  // Prettier — disables rules that conflict with Prettier (must be last)
  eslintConfigPrettier,

  // Project-specific overrides
  {
    files: ['src/**/*.{ts,tsx,astro,mjs,js}'],
    rules: {
      // Allow unused vars prefixed with _
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
    },
  },

  // Node.js scripts — declare Node globals to suppress no-undef false positives
  {
    files: ['scripts/**/*.mjs'],
    languageOptions: {
      globals: {
        console: 'readonly',
        process: 'readonly',
        URL: 'readonly',
        URLSearchParams: 'readonly',
        fetch: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        AbortController: 'readonly',
        Response: 'readonly',
      },
    },
  },

  // Playwright scripts that use page.evaluate() — need browser globals inside callbacks
  {
    files: ['scripts/visual-test.mjs'],
    languageOptions: {
      globals: {
        document: 'readonly',
        getComputedStyle: 'readonly',
        window: 'readonly',
      },
    },
  },

  // CommonJS config files — need module/exports globals
  {
    files: ['**/*.cjs'],
    languageOptions: {
      globals: {
        module: 'readonly',
        exports: 'readonly',
        require: 'readonly',
        __dirname: 'readonly',
        __filename: 'readonly',
      },
    },
  },

  // All scripts and tests — allow unused vars prefixed with _
  {
    files: ['scripts/**/*.mjs', 'tests/**/*.ts'],
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
    },
  },
];
