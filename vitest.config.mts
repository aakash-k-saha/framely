import { defineConfig } from 'vitest/config';

// App unit tests (src/). The API has its own config in api/.
export default defineConfig({
  test: { dir: 'src', setupFiles: ['./src/testSetup.ts'] },
});
