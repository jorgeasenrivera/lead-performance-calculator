import { defineConfig, mergeConfig } from "vite";
import appConfig from "../../vite.config.js";

// These browser jobs mount the app, so standalone evidence and instrumented
// fixtures should not enter Vite's dependency scan.
export default defineConfig(mergeConfig(appConfig, {
  optimizeDeps: { entries: ["index.html"] },
}));
