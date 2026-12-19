import type { BunPlugin } from "bun";
import { readFileSync, statSync } from "node:fs";
import { precompileStyles } from "./precompile-styles.js";
import { compactThemeCssSource } from "../src/frontend/theme/css-minify.js";

const stripZodNonEnglishLocales: BunPlugin = {
  name: "strip-zod-non-english-locales",
  setup(build) {
    build.onLoad(
      { filter: /[\\/]zod[\\/]v4[\\/]locales[\\/](?!en\.js$|index\.js$)[^\\/]+\.js$/ },
      () => ({
        contents: 'export default () => ({ localeError: () => "Invalid input" });',
        loader: "js",
      }),
    );
  },
};

const compactThemeCss: BunPlugin = {
  name: "compact-theme-css",
  setup(build) {
    build.onLoad(
      { filter: /(?:[\\/]src[\\/]frontend[\\/]theme[\\/](?:aperture[\\/])?(?!aperture-assets\.ts$|css-minify\.ts$|contract\.ts$|user-css\.ts$|index\.ts$|.*\.test\.ts$)[^\\/]+\.ts$|[\\/]src[\\/]frontend[\\/](?:settings[\\/](?:controls-css|workspace-css)|image-review[\\/]studio-styles|stage[\\/]dossier-css)\.ts$)/ },
      (args) => ({
        contents: compactThemeCssSource(readFileSync(args.path, "utf8")),
        loader: "ts",
      }),
    );
  },
};

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

async function runBuild(options: {
  entrypoint: string;
  outfile: string;
  target: "bun" | "browser";
}): Promise<void> {
  const result = await Bun.build({
    entrypoints: [options.entrypoint],
    outdir: ".",
    naming: options.outfile.replace(/^\.\//, ""),
    target: options.target,
    format: "esm",
    minify: options.target === "browser" ? true : { whitespace: true, syntax: false, identifiers: false },
    plugins: options.target === "browser"
      ? [stripZodNonEnglishLocales, precompileStyles, compactThemeCss]
      : [stripZodNonEnglishLocales],
  });
  if (!result.success) {
    for (const log of result.logs) console.error(log);
    process.exit(1);
  }
  const size = statSync(options.outfile).size;
  console.log(`Built ${options.outfile} (${formatBytes(size)})`);
}

const demoOnly = process.argv.includes("--demo");
if (demoOnly) {
  await runBuild({
    entrypoint: "./src/demo.ts",
    outfile: "./demo/demo.js",
    target: "browser",
  });
} else {
  await runBuild({
    entrypoint: "./src/backend.ts",
    outfile: "./dist/backend.js",
    target: "bun",
  });
  await runBuild({
    entrypoint: "./src/frontend.ts",
    outfile: "./dist/frontend.js",
    target: "browser",
  });
}
