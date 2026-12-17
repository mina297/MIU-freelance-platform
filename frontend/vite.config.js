import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Dev server only. Preview and production do not use this proxy.
  // GET /api/v1/help/articles is forwarded to the shared backend.
  // The build settings below are unchanged.
  server: {
    proxy: {
      "/api": {
        target: "http://localhost:3099",
        changeOrigin: true,
      },
    },
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: "vendor", test: /[\\/]node_modules[\\/]/ }],
        },
      },
    },
  },
});
