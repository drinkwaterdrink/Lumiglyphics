import { LUMIGLYPHICS_VERSION } from "./build-info.js";

export interface ReleaseHighlight {
  version: string;
  title: string;
  bullets: readonly string[];
}

export const CURRENT_RELEASE_HIGHLIGHTS: ReleaseHighlight = {
  version: LUMIGLYPHICS_VERSION,
  title: `What's New in v${LUMIGLYPHICS_VERSION}`,
  bullets: [
    "Mobile tab-wake recovery syncs in-flight generation state automatically after app switching or screen lock.",
    "Algorithmic WCAG >= 4.5:1 chrome contrast guard and procedural SVG fallback backdrops improve readability and empty-stage polish.",
    "One-click Lumiverse character avatar export (with 1:1 square cropper) and idempotent native gallery saving in Artwork Studio & Character Folio.",
    "Optional opt-in PNG-to-WebP storage optimization (Settings → Images → Advanced generation) and lean paginated chat reads on supported hosts.",
  ],
};
