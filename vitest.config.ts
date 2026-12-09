import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Keep compiled build output out of the test run: the server build
    // (tsc -b) emits test files into apps/*/dist alongside the app code
    exclude: [...configDefaults.exclude, "**/dist/**"],
  },
});
