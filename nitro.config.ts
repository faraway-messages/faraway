import { defineConfig } from "nitro";

export default defineConfig({
  modules: ["workflow/nitro"],
  routes: { "/**": "./src/index.ts" },
  plugins: ["./src/plugins/start-world.ts"],
  traceDeps: ["@workflow/world-local"],
});
