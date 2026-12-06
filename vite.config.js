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
    // json-schema-form's ESM imports "lodash/get" with no extension, which Node's resolver
    // rejects: let Vite transform it instead of loading it raw.
    server: { deps: { inline: ["@remoteoss/json-schema-form"] } },
  },
});
