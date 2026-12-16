import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig([
  ...tseslint.configs.recommended,
  globalIgnores([
    "node_modules/**",
    "web/**",
    // The Expo app, the CLI and the MCP server have their own config.
    "apps/**",
    "cli/**",
    "mcp-server/**",
  ]),
]);
