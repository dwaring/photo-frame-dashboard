import tseslint from "typescript-eslint";
import hooks from "eslint-plugin-react-hooks";
import globals from "globals";
export default tseslint.config(...tseslint.configs.recommended, {
  files: ["family-credits/src/**/*.{ts,tsx}"],
  languageOptions: { globals: globals.browser },
  plugins: { "react-hooks": hooks },
  rules: {
    "react-hooks/rules-of-hooks": "error",
    "react-hooks/exhaustive-deps": "error",
    "@typescript-eslint/no-explicit-any": "error",
  },
});
