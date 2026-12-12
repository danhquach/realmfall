import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.ts';

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      // Unit tests cover the pure simulation (src/core/**), the save's
      // storage glue (src/storage/**), the sprite files (src/art/**) and the
      // stores bar's colour contrast (src/ui/**, read as text). The DOM layer is
      // kept thin and is not unit-tested here.
      include: [
        'src/core/**/*.test.ts',
        'src/storage/**/*.test.ts',
        'src/art/**/*.test.ts',
        'src/ui/**/*.test.ts',
      ],
      environment: 'node',
      // The away-time tests replay up to 8 game hours (~115,000 steps); shared CI runners are a
      // few times slower than a laptop, so the 5 s default fails them at random (#149).
      testTimeout: 20_000,
    },
  }),
);
