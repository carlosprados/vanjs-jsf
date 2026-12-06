import { defineConfig } from "vite";

export default defineConfig({
  server: {
    open: true, // Abre el navegador automáticamente
    port:3030,
    watch: {
      usePolling: true, // Garantiza que los cambios se detecten en todas las plataformas
    },
  },
  test: {
    environment: "happy-dom",
    include: ["tests/**/*.test.ts"],
    // Run json-schema-form through Vite so the tests use its ESM build, as bundlers do (raw
    // Node loads its CJS build instead; scripts/pack-smoke.sh covers that path).
    server: { deps: { inline: ["@remoteoss/json-schema-form"] } },
  },
});
