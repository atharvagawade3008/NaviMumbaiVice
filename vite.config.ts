/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: "vendor-three",
              test: /node_modules[\\/]three/,
              priority: 20,
            },
            {
              name: "vendor-rapier",
              test: /node_modules[\\/]@dimforge[\\/]rapier3d-compat/,
              priority: 20,
            },
            {
              name: "vendor-app",
              test: /node_modules[\\/](react|react-dom|zustand|zod)/,
              priority: 10,
            },
          ],
        },
      },
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
  },
});
