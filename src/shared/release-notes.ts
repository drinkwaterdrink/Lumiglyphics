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
    "Restored smooth scene crossfades & zoom-in transitions, added gentle compositor-only Ken Burns drift, and gated heavy backdrop blur to letterboxed images only.",
    "Fixed Fullscreen Lightbox preset theming, Info Drawer overlap, and listener cleanup; paused RPG Roll Theatre auto-dismiss when Push Effort is available.",
    "Unified semantic light/dark status tokens, fixed rain-mode blur stutter & reduced-motion behavior, added keyboard focus rings & 44px touch targets, and replaced Folio tab emojis with SVG icons.",
    "Decluttered Character Folio hero & gallery cards, removed duplicate Studio CSS/buttons, pinned Quick Director's action footer, grouped Settings Reading toggles, and indexed all setting fields in the '/' Command Palette.",
  ],
};
