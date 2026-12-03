import coreWebVitals from "eslint-config-next/core-web-vitals";
import typescript from "eslint-config-next/typescript";
import jsxA11y from "eslint-plugin-jsx-a11y";
import unicorn from "eslint-plugin-unicorn";

const TS_FILES = ["**/*.{ts,tsx,mts,cts}"];

const config = [
  ...coreWebVitals,
  ...typescript,
  unicorn.configs.recommended,
  {
    settings: { react: { version: "19" }, next: { rootDir: "apps/web" } },
    linterOptions: { reportUnusedDisableDirectives: "error" },
  },
  {
    rules: {
      ...jsxA11y.flatConfigs.recommended.rules,

      // --- React -------------------------------------------------------------
      "react/no-danger": "error",
      "react/no-danger-with-children": "error",
      "react/jsx-no-target-blank": "error",
      "react/jsx-no-script-url": "error",
      "react/no-unescaped-entities": "error",
      "react/jsx-key": "error",
      "react/self-closing-comp": "error",
      "react/jsx-no-useless-fragment": "error",
      "react/function-component-definition": [
        "error",
        { namedComponents: "function-declaration", unnamedComponents: "arrow-function" },
      ],
      "react/jsx-boolean-value": ["error", "never"],
      "react/jsx-curly-brace-presence": ["error", { props: "never", children: "never" }],
      "react/jsx-fragments": ["error", "syntax"],
      "react/jsx-no-leaked-render": ["error", { validStrategies: ["ternary"] }],
      "react/jsx-sort-props": [
        "error",
        { callbacksLast: true, shorthandFirst: true, reservedFirst: true, ignoreCase: true },
      ],
      "react/no-array-index-key": "error",
      "react/no-unstable-nested-components": ["error", { allowAsProps: true }],
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error",

      // --- Functions: declarations for named functions, arrows for callbacks -
      "func-style": ["error", "declaration", { allowArrowFunctions: false }],
      "prefer-arrow-callback": ["error", { allowNamedFunctions: false, allowUnboundThis: true }],

      // --- Variables: const unless reassignment is required ------------------
      "prefer-const": ["error", { destructuring: "all", ignoreReadBeforeAssign: false }],
      "no-var": "error",
      "no-undef-init": "error",
      "one-var": ["error", "never"],

      // --- Control flow: early return, no else after return, no nesting -----
      "no-else-return": ["error", { allowElseIf: false }],
      "no-lonely-if": "error",
      "no-useless-return": "error",
      "consistent-return": "error",
      "default-case-last": "error",
      "no-fallthrough": "error",
      "no-unreachable-loop": "error",
      "no-cond-assign": ["error", "always"],
      "no-constant-condition": ["error", { checkLoops: "allExceptWhileTrue" }],
      "no-constant-binary-expression": "error",
      "no-sequences": "error",
      "guard-for-in": "error",
      "no-labels": ["error", { allowLoop: false, allowSwitch: false }],
      "no-with": "error",

      // --- Expressions: one obvious form ------------------------------------
      eqeqeq: ["error", "always", { null: "ignore" }],
      "no-nested-ternary": "error",
      "no-unneeded-ternary": ["error", { defaultAssignment: false }],
      "no-implicit-coercion": [
        "error",
        { boolean: true, number: true, string: true, disallowTemplateShorthand: true },
      ],
      "prefer-template": "error",
      "prefer-object-spread": "error",
      "prefer-object-has-own": "error",
      "prefer-exponentiation-operator": "error",
      "prefer-numeric-literals": "error",
      "prefer-spread": "error",
      "prefer-rest-params": "error",
      "prefer-destructuring": [
        "error",
        { array: false, object: true },
        { enforceForRenamedProperties: false },
      ],
      "no-array-constructor": "error",
      "no-new-wrappers": "error",
      "no-object-constructor": "error",
      "no-useless-computed-key": "error",
      "no-useless-rename": "error",
      "no-self-compare": "error",
      "no-template-curly-in-string": "error",
      "no-unmodified-loop-condition": "error",
      "symbol-description": "error",
      "object-shorthand": ["error", "always"],

      // --- Safety -----------------------------------------------------------
      "no-eval": "error",
      "no-implied-eval": "error",
      "no-new-func": "error",
      "no-script-url": "error",
      "no-throw-literal": "error",
      "no-return-assign": ["error", "always"],
      "no-param-reassign": ["error", { props: false }],
      "no-shadow": "off",
      "no-await-in-loop": "error",
      radix: "error",
      "no-console": ["error", { allow: ["warn", "error"] }],
      "no-restricted-syntax": [
        "error",
        {
          selector: "TSEnumDeclaration",
          message: "Use a string-literal union or `as const` object instead of enum.",
        },
      ],

      // --- Imports ----------------------------------------------------------
      "import/first": "error",
      "import/no-duplicates": "error",
      "import/no-self-import": "error",
      "import/no-mutable-exports": "error",
      "import/newline-after-import": "error",

      // --- Unicorn: project-specific concessions ----------------------------
      "unicorn/no-null": "off", // null is part of the API and database contract
      "unicorn/prevent-abbreviations": "off", // domain names are already terse
      "unicorn/no-array-callback-reference": "off", // named handlers are clearer
      "unicorn/no-array-reduce": "off", // reduce is allowed when it reads well
      "unicorn/no-await-expression-member": "off", // `(await x).y` reads fine
      "unicorn/consistent-function-scoping": "off", // local helpers may stay local
      "unicorn/import-style": "off", // named imports are explicit
      "unicorn/prefer-string-raw": "off", // escaping is clearer than String.raw here
      "unicorn/catch-error-name": ["error", { ignore: ["reason"] }],
      "unicorn/prefer-switch": [
        "error",
        { minimumCases: 2, emptyDefaultCase: "no-default-comment" },
      ],
      "unicorn/prefer-ternary": ["error", "always"],
      "no-void": "off", // `void promise` is the project's explicit fire-and-forget marker
      "require-atomic-updates": "off", // false positives on plain state assignment
    },
  },
  {
    files: TS_FILES,
    languageOptions: {
      parserOptions: {
        projectService: { allowDefaultProject: ["*.mjs", "*.js"] },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // --- Promise / async --------------------------------------------------
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-misused-promises": "error",
      "@typescript-eslint/await-thenable": "error",
      "@typescript-eslint/return-await": ["error", "in-try-catch"],
      "@typescript-eslint/no-confusing-void-expression": [
        "error",
        { ignoreArrowShorthand: true, ignoreVoidOperator: true },
      ],
      "@typescript-eslint/no-meaningless-void-operator": "error",

      // --- Types -------------------------------------------------------------
      "@typescript-eslint/consistent-type-imports": [
        "error",
        { prefer: "type-imports", fixStyle: "inline-type-imports" },
      ],
      "@typescript-eslint/consistent-type-definitions": ["error", "type"],
      "@typescript-eslint/consistent-indexed-object-style": ["error", "record"],
      "@typescript-eslint/consistent-type-assertions": [
        "error",
        { assertionStyle: "as", objectLiteralTypeAssertions: "never" },
      ],
      "@typescript-eslint/consistent-generic-constructors": ["error", "constructor"],
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-non-null-assertion": "error",
      "@typescript-eslint/no-unnecessary-type-assertion": "error",
      "@typescript-eslint/no-unnecessary-boolean-literal-compare": "error",
      "@typescript-eslint/no-unnecessary-type-arguments": "error",
      "@typescript-eslint/no-unnecessary-condition": "error",
      "@typescript-eslint/no-unnecessary-template-expression": "error",
      "@typescript-eslint/no-import-type-side-effects": "error",
      "@typescript-eslint/no-base-to-string": "error",
      "@typescript-eslint/no-for-in-array": "error",
      "@typescript-eslint/no-redundant-type-constituents": "error",
      "@typescript-eslint/no-dynamic-delete": "error",
      "@typescript-eslint/no-extraneous-class": "error",
      "@typescript-eslint/related-getter-setter-pairs": "error",
      "@typescript-eslint/use-unknown-in-catch-callback-variable": "error",
      "@typescript-eslint/class-literal-property-style": ["error", "fields"],
      "@typescript-eslint/method-signature-style": ["error", "property"],
      "@typescript-eslint/unified-signatures": "error",

      // --- Expressions ------------------------------------------------------
      "@typescript-eslint/prefer-nullish-coalescing": "error",
      "@typescript-eslint/prefer-optional-chain": "error",
      "@typescript-eslint/prefer-includes": "error",
      "@typescript-eslint/prefer-string-starts-ends-with": "error",
      "@typescript-eslint/prefer-regexp-exec": "error",
      "@typescript-eslint/prefer-for-of": "error",
      "@typescript-eslint/prefer-find": "error",
      "@typescript-eslint/prefer-function-type": "error",
      "@typescript-eslint/strict-boolean-expressions": "error",
      "@typescript-eslint/switch-exhaustiveness-check": [
        "error",
        { considerDefaultExhaustiveForUnions: true },
      ],
      "@typescript-eslint/only-throw-error": "error",
      "@typescript-eslint/no-shadow": "error",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrorsIgnorePattern: "^_" },
      ],
      "@typescript-eslint/array-type": ["error", { default: "array-simple" }],
      "@typescript-eslint/ban-ts-comment": [
        "error",
        { "ts-expect-error": "allow-with-description", "ts-ignore": true, "ts-nocheck": true },
      ],
    },
  },
  {
    files: ["**/*.test.{ts,tsx}", "**/*.spec.{ts,tsx}", "**/test/**"],
    rules: {
      "func-style": ["error", "declaration", { allowArrowFunctions: true }],
      "unicorn/no-useless-undefined": "off",
      "no-await-in-loop": "off",
      "@typescript-eslint/no-non-null-assertion": "off",
      "react/no-unstable-nested-components": "off",
      "no-console": "off",
      "unicorn/no-process-exit": "off",
    },
  },
  {
    files: ["**/*.d.ts"],
    rules: { "@typescript-eslint/consistent-type-definitions": "off" },
  },
  {
    files: ["**/scripts/**", "apps/messaging/src/main.ts"],
    rules: {
      "no-console": "off",
      "no-await-in-loop": "off",
      "unicorn/no-process-exit": "off",
    },
  },
  {
    ignores: [
      "**/node_modules/**",
      "**/.next/**",
      "**/dist/**",
      "**/next-env.d.ts",
      "**/coverage/**",
    ],
  },
];

export default config;
