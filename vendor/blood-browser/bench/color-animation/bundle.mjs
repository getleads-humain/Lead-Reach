import { build } from "esbuild";
await build({
  entryPoints: ["react-entry.jsx"],
  bundle: true,
  minify: true,
  format: "iife",
  platform: "browser",
  outfile: "react-bundle.js",
  define: { "process.env.NODE_ENV": '"production"' },
});
