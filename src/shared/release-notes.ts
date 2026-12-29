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
    "Algorithmic WCAG >= 4.5:1 chrome contrast guard keeps reader buttons & text crisp across all themes.",
    "Procedural SVG fallback backdrops give empty or Data-Saver stage slots subtle illustrated atmosphere.",
    "Configurable AI feature token limit (default 12,000), {{user}} Character DNA toggle, and one-tap Set as global default image model.",
  ],
};
