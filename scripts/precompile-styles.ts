import type { BunPlugin } from "bun";
import { compactCss } from "../src/frontend/theme/css-minify.js";

// Work on the stylesheet literals before bundling. Keep interpolated fragments
// as references so CSS that several views use still ships only once.
const stylesheets = /[\\/]frontend[\\/]theme[\\/](?:(?:base-css|outer-css|reader-shell-css)|aperture[\\/][\w-]+)\.ts$/;
const stylesheetLiteral = /(`)([^`]*)(`)/g;
const interpolation = /(\$\{\w+\})/g;

export const precompileStyles: BunPlugin = {
  name: "precompile-static-shadow-styles",
  setup(build) {
    build.onLoad({ filter: stylesheets }, async ({ path }) => {
      const source = await Bun.file(path).text();
      const contents = source.replace(stylesheetLiteral, (_, open: string, css: string, close: string) => {
        const pieces = css.split(interpolation);
        return open + pieces.map((piece, index) => index % 2 ? piece : compactCss(piece)).join(" ") + close;
      });
      return { contents, loader: "ts" };
    });
  },
};
