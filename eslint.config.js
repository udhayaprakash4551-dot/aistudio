import firebaseRules from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', '.knowly-uploads/**/*'],
  },
  {
    files: ['**/*.rules'],
    plugins: {
      '@firebase/security-rules': firebaseRules,
    },
    languageOptions: {
      parser: firebaseRules.parser,
    },
    rules: {
      ...firebaseRules.configs.recommended.rules,
    },
  },
];
