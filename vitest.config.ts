import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    name: 'ui',
    include: ['test/**/*.test.ts'],
    environment: 'node',
    server: { deps: { inline: [/@openmemorykit\//] } },
    coverage: {
      provider: 'v8',
      include: ['src/validation/**', 'src/sdk/core/**', 'src/sdk/fivem/**'],
      thresholds: { lines: 95, branches: 95 },
    },
  },
})
