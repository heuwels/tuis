import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    // Vitest on Bun loads the CommonJS build of zod with no "z" export. Use the ES build.
    server: { deps: { inline: ["zod"] } },
    exclude: ["node_modules/**", "apps/**", "cli/**", "mcp-server/**", "web/**"],
  },
});
