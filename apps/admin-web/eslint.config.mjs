import config from '@fastfood/eslint-config/react';

export default [
  ...config,
  {
    files: ['src/app/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'ImportDeclaration[source.value=/\\.module\\.css$/]',
          message:
            'Do not add *.module.css under src/app/ (ADR-024 Faz 6). Use Tailwind utilities and src/components/ui/.',
        },
      ],
    },
  },
  {
    ignores: [
      '.next/**',
      'next-env.d.ts',
      // Vendored MapLibre dist copied by scripts/copy-maplibre-vendor.mjs (ADR-026)
      'public/vendor/**',
    ],
  },
];
