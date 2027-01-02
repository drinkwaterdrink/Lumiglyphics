/** Settings-only layout. Reader themes and user CSS remain independent. */
export const WORKSPACE_CSS=`
:host{overflow-wrap:anywhere;font-size:1rem;--set-radius:min(var(--vn-shell-radius,14px),16px);--set-control:44px}
[data-shell]{padding:16px 16px calc(20px + env(safe-area-inset-bottom,0px));gap:12px;max-width:1120px;margin:auto}
[data-workspace-header]{display:flex;flex-wrap:wrap;align-items:center;gap:8px;background:var(--set-field);border:1px solid var(--set-border);border-radius:var(--set-radius);padding:4px;min-width:0;box-shadow:var(--vn-shell-shadow,none)}
[data-workspace-header] button{border:0;background:transparent;border-radius:calc(var(--set-radius) * .7);min-width:44px;padding:8px 10px}
[data-toggle-search] svg{display:block;width:20px;height:20px}
[data-category-picker]{flex:1 1 8rem;display:flex;justify-content:space-between;align-items:center;gap:8px;min-width:0;text-align:left}
[data-page-label]{overflow-wrap:anywhere}
[data-all-settings]{font-weight:500}
[data-topbar]{gap:0;min-height:0}
[data-topbar]:has([data-status]:empty) [data-status]{display:none}
[data-search]{flex-basis:100%;margin-bottom:8px}
[data-search] input{padding:10px 12px;border-radius:10px}
[data-search-results]{position:static;margin-top:8px;max-height:none;overflow:visible;box-shadow:none}
[data-layout]{display:block}
[data-nav]{display:none;position:static;margin:0;padding:0;border:0;background:var(--set-field)}
[data-panes]{display:block;min-width:0}
[data-pane]{gap:20px;padding:8px 0 16px}
[data-pane-head]{gap:6px;margin:0 0 4px}
[data-pane-head] h2{font-family:var(--set-display-font,inherit);font-size:1.55rem;letter-spacing:-.01em;outline-offset:4px}
[data-pane-head] p{font-size:.98rem;line-height:1.5}
[data-home]{display:grid;gap:20px;padding-top:12px}
[data-home] h1{font-family:var(--set-display-font,inherit);font-size:1.85rem;margin:0 0 4px;line-height:1.2}
[data-home-categories]{display:grid;gap:0;border-top:1px solid var(--set-border)}
[data-home-categories] button,[data-page-links] button,[data-category-options] button{width:100%;display:flex;align-items:center;gap:14px;text-align:left;white-space:normal;border:0;border-bottom:1px solid var(--set-border);border-radius:0;background:transparent;padding:16px 4px;min-height:64px}
[data-home-categories] svg{width:24px;height:24px;flex:none;color:var(--set-accent)}
[data-home-categories] button>span:nth-last-child(2),[data-page-links] button>span:first-child{flex:1;min-width:0}
[data-home-categories] b,[data-page-links] b{display:block;font-size:1rem;font-weight:650}
[data-home-categories] small,[data-page-links] small{font-size:.9rem;margin-top:3px}
[data-page-links]{display:grid;border-top:1px solid var(--set-border)}
[data-workspace-page]{display:grid;gap:20px;min-width:0}
[data-group]{border:0;border-radius:0;background:transparent;padding:0 0 20px;border-bottom:1px solid var(--set-border);gap:16px;scroll-margin:16px}
[data-group-head] h3{font-size:1.05rem}
[data-apply-chip]{display:inline-flex;white-space:normal;max-width:100%}
[data-setup-invite]{display:flex;flex-wrap:wrap;gap:12px;align-items:center;padding:14px;border:1px solid var(--set-border);background:var(--set-field);border-radius:var(--set-radius)}
[data-setup-invite]>div:first-child{flex:1 1 16rem;min-width:0}
[data-setup-invite] small{display:block;margin-top:4px}
[data-home-shortcuts] button{min-height:44px;max-width:100%}
[data-rpg-home-banner]{flex-wrap:wrap;gap:10px}
[data-rpg-home-banner]>div{min-width:0}

[data-options]{grid-template-columns:1fr;gap:0}
[data-options] label{border-radius:8px;background:transparent;padding:10px;min-height:44px;border-color:transparent}
[data-options] label small{font-size:.9rem}
[data-options] label:has(input:checked){background:color-mix(in srgb,var(--set-accent) 9%,var(--set-field))}
[data-source-options] label:not(:has(input:checked)) small{display:none}
button{border-radius:9px;white-space:normal;min-height:44px}
summary{min-height:44px;align-content:center}
input,select,textarea{min-width:0;max-width:100%;font-size:1rem!important}
textarea{font-family:inherit;line-height:1.6;min-height:130px}
textarea[spellcheck=false]{font-family:var(--lumiverse-font-mono,ui-monospace,monospace)}
[data-segments]{gap:4px;display:grid;grid-template-columns:repeat(auto-fit,minmax(70px,1fr))}
[data-segments] label{justify-content:center;border-radius:8px;padding:8px;white-space:normal;text-align:center}
[data-character-tabs]{display:flex;gap:8px;border-bottom:1px solid var(--set-border);padding-bottom:12px}
[data-character-tabs] button{flex:1;background:transparent}
[data-character-tabs] [aria-pressed=true]{background:var(--set-hover);border-color:var(--set-accent)}
[data-draft-bar]{position:sticky;bottom:calc(.75rem + var(--reader-keyboard-inset,0px) + env(safe-area-inset-bottom,0px));z-index:10;display:flex;flex-wrap:wrap;gap:12px;background:var(--set-field);border:1px solid var(--set-border);border-radius:12px;padding:16px;margin-top:16px;box-shadow:0 8px 24px rgba(0,0,0,.22)}
[data-draft-bar] small{font-size:.9rem}
dialog{width:min(440px,calc(100% - 24px));max-height:calc(100dvh - 32px);overflow:auto;padding:20px;border:1px solid var(--set-border);border-radius:16px;background:var(--set-field);color:var(--set-text);font:inherit;box-shadow:0 20px 60px #0006}
dialog::backdrop{background:#0008}
dialog header{display:flex;gap:12px;align-items:center;justify-content:space-between}
dialog header button{min-width:44px}
dialog p{margin:12px 0 20px}
[data-category-options]{display:grid;margin-top:12px}
[data-category-options] button{justify-content:space-between}
.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
[data-route-hidden]{display:none!important}
[data-setup]{display:none!important}
[data-shell][data-show-onboarding] [data-setup]{display:grid!important}
@container(min-width:800px){
 :host(:not([data-vn-workspace-tool])) [data-layout]{display:grid;grid-template-columns:216px minmax(0,1fr);gap:28px}
 :host(:not([data-vn-workspace-tool])) [data-nav]{display:block;background:transparent}
 :host(:not([data-vn-workspace-tool])) [data-tablist]{display:flex;flex-direction:column;overflow:visible}
 :host(:not([data-vn-workspace-tool])) [data-tab]{min-height:52px;border-radius:9px;padding:10px;white-space:normal}
 :host(:not([data-vn-workspace-tool])) [data-tab-summary]{display:block;font-size:.85rem;white-space:normal}
 :host(:not([data-vn-workspace-tool])) [data-workspace-header]{background:transparent;border:0;padding:0}
 :host(:not([data-vn-workspace-tool])) [data-category-picker]{pointer-events:none;font-size:1rem;color:var(--set-muted)}
 :host(:not([data-vn-workspace-tool])) [data-category-picker]>span:last-child{display:none}
}
@container(max-width:420px){
  [data-draft-bar]{padding:10px;gap:8px;bottom:calc(.25rem + var(--reader-keyboard-inset,0px) + env(safe-area-inset-bottom,0px))}
  [data-draft-bar] [data-actions]{width:100%;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.5fr)}
  [data-draft-bar] button{min-width:0;padding-inline:6px;overflow-wrap:anywhere}
  [data-setup]{padding:12px}
  [data-setup] li{gap:8px}
  [data-setup] footer button{flex:1 1 auto}
  [data-row]{grid-template-columns:1fr}[data-all-settings] span{display:none}[data-all-settings]{font-size:1.2rem}[data-preset-row]{display:grid;grid-template-columns:1fr}}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
:host([data-vn-workspace-tool]) [data-workspace-header]{position:sticky;top:0;z-index:6;padding:2px 4px;min-height:36px}
:host([data-vn-workspace-tool]) [data-workspace-header]:has([data-all-settings][hidden]):not(:has([data-search]:not([hidden]))){display:none}
:host([data-vn-workspace-tool]) [data-home] h1{display:none}
@container(max-width:420px){[data-all-settings] span{display:none}[data-all-settings]{font-size:1.2rem}[data-preset-row]{display:grid;grid-template-columns:1fr}[data-draft-bar] [data-actions]{width:100%}[data-draft-bar] [data-actions] button{flex:1 1 auto}}

[data-settings-workspaces]{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,15rem),1fr));gap:8px;align-items:start}
[data-settings-workspace]{min-width:0;border:1px solid var(--set-border);border-radius:var(--set-radius);background:var(--set-field)}
[data-settings-workspace] summary,[data-legacy-settings] summary{min-height:48px;padding:12px;box-sizing:border-box;cursor:pointer}
[data-settings-workspace] .settings-menu{padding:0 8px 8px}
[data-settings-workspace] [data-workspace-shortcut]{min-height:48px;width:100%;display:block;text-align:start;white-space:normal;overflow-wrap:anywhere}
[data-settings-workspace] :focus-visible,[data-legacy-settings] summary:focus-visible{outline:2px solid var(--set-accent);outline-offset:-2px}
`;
