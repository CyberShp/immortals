import tseslint from 'typescript-eslint';
export default tseslint.config(
  {
    ignores: [
      'dist/**',
      'node_modules/**',
      'artifacts/**',
      'art-source/jiudu/three/vendor/**',
      'art-source/jiudu/three/dist/**',
    ],
  },
  ...tseslint.configs.recommended,
  {
    // The offline preview loads classic scripts in order, sharing their declared exports.
    files: ['art-source/jiudu/demo/src/*.js'],
    languageOptions: { sourceType: 'script' },
  },
  {
    files: ['art-source/jiudu/**/*.cjs'],
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
);
