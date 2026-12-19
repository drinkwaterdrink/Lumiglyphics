import type { SpindleFrontendContext } from "lumiverse-spindle-types";

export type OverrideHost = "BubbleMessage" | "MinimalMessage" | "MessageEditArea" | "InputArea";

export type ComponentOverrideHandle = { destroy(): void };

export type ComponentOverrideFn = (options: {
  host: OverrideHost;
  mode: "wrap" | "replace";
  priority?: number;
  component: (props: Record<string, unknown>) => unknown;
}) => ComponentOverrideHandle;

export type StagingFrontendContext = Omit<SpindleFrontendContext, "ui"> & {
  registerComponentOverride?: ComponentOverrideFn;
  ui: Omit<SpindleFrontendContext["ui"], "registerComponentOverride"> & {
    registerComponentOverride?: ComponentOverrideFn;
  };
};

export function stagingContext(ctx: SpindleFrontendContext): StagingFrontendContext {
  return ctx as StagingFrontendContext;
}

export function getRegisterComponentOverride(ctx: StagingFrontendContext): ComponentOverrideFn | undefined {
  if (typeof ctx.registerComponentOverride === "function") return ctx.registerComponentOverride;
  if (typeof ctx.ui?.registerComponentOverride === "function") return ctx.ui.registerComponentOverride;
  return undefined;
}

export function supportsVisualNovelOverlay(ctx: StagingFrontendContext): boolean {
  return typeof ctx.ui?.mountApp === "function"
    && typeof getRegisterComponentOverride(ctx) === "function";
}
