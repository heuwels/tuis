import path from 'node:path'
import { defineConfig } from 'vitest/config'

// The unit tests cover the API client, the demo server and the date logic. They do not load React Native.
export default defineConfig({
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  test: { include: ['tests/**/*.test.ts'] },
})
