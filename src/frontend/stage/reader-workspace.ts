import {ResumeCard,type ResumeCardModel} from './resume-card.js';
import { SETTINGS_PAGES, type SettingsDestination } from '../settings/routes.js';
import { APERTURE_ICONS } from '../theme/aperture-theme.js';

export type ReaderDestination = 'story' | 'character' | 'artwork' | 'history' | 'settings';
export interface WorkspaceSurface {
  element: HTMLElement;
  /** Hide legacy launchers at home; native host Settings remains available. */
  hideAtHome?: boolean;
  /** Enter/leave change visibility only; the owner retains drafts and request state. */
  enter: () => void;
  leave: () => void;
  back?: () => boolean;
}
const destinations: ReadonlyArray<{ id: ReaderDestination; label: string; icon: string; hint: string }> = [
  { id: 'story', label: 'World Lens', icon: 'world', hint: 'Places, items, threads & revealed documents' },
  { id: 'character', label: 'Cast', icon: 'cast', hint: 'Character Folio & appearance DNA' },
  { id: 'artwork', label: 'Artwork', icon: 'art', hint: 'Review, replace & inspect pictures' },
  { id: 'history', label: 'History', icon: 'history', hint: 'Earlier passages & saved pictures' },
  { id: 'settings', label: 'Settings', icon: 'settings', hint: 'Every preference, in one place' },
];
const paths: Record<string, string> = {
  read: '<path d="M12 5c-3-2-7-2-10-1v15c3-1 7-1 10 1 3-2 7-2 10-1V4c-3-1-7-1-10 1Zm0 0v15"/>',
  world: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c5 5 5 13 0 18-5-5-5-13 0-18Z"/>',
  cast: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  art: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1.5"/><path d="m3 17 5-5 4 4 4-6 5 7"/>',
  history: '<path d="M3 10a9 9 0 1 1 2 8M3 4v6h6M12 7v5l3 2"/>',
  settings: '<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3"/><circle cx="15" cy="17" r="3"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  back: '<path d="m14 6-6 6 6 6M8 12h13"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  focus: '<path d="M8 3H3v5M16 3h5v5M3 16v5h5M21 16v5h-5"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
};
export const readerIcon = (name: string): string => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${paths[name] ?? paths.read}</svg>`;

/** One navigation owner; tool owners still own their data and operations.
 * No story text, model requests or configuration copies are kept here. */
export class ReaderWorkspace {
  private readonly resumeCard: ResumeCard;
  private readonly header: HTMLElement;
  private readonly panel: HTMLElement;
  private readonly content: HTMLElement;
  private readonly title: HTMLElement;
  private readonly subtitle: HTMLElement;
  private readonly closeButton: HTMLButtonElement;
  private readonly backButton: HTMLButtonElement;
  readonly worldStrip: HTMLElement;
  private readonly more: HTMLElement;
  private readonly search: HTMLDialogElement;
  private readonly input: HTMLInputElement;
  private readonly results: HTMLElement;
  private readonly apertureOverlay: HTMLElement;
  private readonly abort = new AbortController();
  private readonly tools = new Map<ReaderDestination, WorkspaceSurface>();
  private readonly lazyTools = new Map<ReaderDestination, () => WorkspaceSurface>();
  private current: ReaderDestination | 'more' | null = null;
  private historyStack: Array<{ destination: ReaderDestination | 'more'; opener: HTMLElement | null; onReturn?: (() => void) | undefined }> = [];
  private activeReturnAction: (() => void) | undefined;
  private changing = false;
  private destroyed = false;
  private opener: HTMLElement | null = null;
  private readonly homes = new Map<HTMLElement, {parent: Node; next: Node | null}>();
  private readonly scroll = new Map<ReaderDestination, number>();
  private readonly media: MediaQueryList | undefined;
  private readonly onMedia = (): void => this.syncReader();
  private readonly onViewportResize = (): void => this.syncViewport();
  private readonly musicPicker=document.createElement("select");
  private musicTracks:Array<{url:string;label:string}>=[];
  onMusicSelection:((track:string|null)=>void)|undefined;
  onWorkspaceOpen: (() => void) | undefined;
  onSettingsPage: ((page: string) => void) | undefined;
  onOpenSettingsDestination: ((destination: SettingsDestination, options?: { preserveDraft?: boolean; fromExternalTool?: boolean }) => void) | undefined;
  onReopenSpeechDock: ((focusSelector?: string) => void) | undefined;

  constructor(private readonly shell: HTMLElement, private readonly reader: HTMLElement,
    private readonly pause: () => void, private readonly focusReader: () => void,
    private readonly onExit?: () => void) {
    this.resumeCard=new ResumeCard(focusReader);shell.append(this.resumeCard.element);
    shell.dataset.vnReaderFirst = 'true';
    const wrapper = document.createElement('div');
    wrapper.innerHTML = `<header data-vn-reader-header class="reader-topbar">
      <button type="button" class="round-ghost vn-pyramid-menu-btn" data-aperture-open aria-label="Open Lumiglyphics APERTURE navigation" title="Lumiglyphics Menu">${APERTURE_ICONS.pyramid}</button>
      <div class="reading-heading" style="padding-left:4px">
        <strong data-reader-caption-strong>Current Scene</strong>
        <small data-reader-caption-small data-reader-caption>Visual novel</small>
      </div>
      <div data-reader-header-actions class="topbar-actions" style="display:flex;align-items:center;gap:6px;margin-left:auto">
        <button type="button" class="round-ghost" data-action="cast-toggle" title="Toggle cast portraits" aria-label="Toggle cast portraits">${APERTURE_ICONS.cast}</button>
        <button type="button" class="round-ghost" data-action="panels-toggle" title="Pin a card from this reply" aria-label="Open Panels" hidden>${APERTURE_ICONS.panel}</button>
        <button type="button" class="round-ghost" data-action="voice-toggle" title="Voice controls" aria-label="Voice controls">${APERTURE_ICONS.speaker}</button>
        <button type="button" class="round-ghost" data-action="studio-toggle" title="Art Studio" aria-label="Open Art Studio" aria-expanded="false">${APERTURE_ICONS.image}<span data-reader-attention hidden></span></button>
        <button type="button" class="round-ghost" data-reader-search title="Search menus and settings (/)" aria-label="Search menus and settings (/)">${readerIcon('search')}</button>
        <button type="button" data-reader-focus aria-label="Focus reading" aria-keyshortcuts="[">${readerIcon('focus')}<span>Hide chrome</span><kbd>[</kbd></button>
        <button type="button" class="round-ghost" data-action="chat-exit" title="Back to chat" aria-label="Back to Lumiverse chat">${APERTURE_ICONS.chat}</button>
      </div>
    </header>
    <aside data-vn-workspace hidden aria-label="Reader workspace" tabindex="-1">
      <header data-workspace-heading><button type="button" class="workspace-back-btn" data-workspace-back aria-label="Go back to previous screen" title="Back">${APERTURE_ICONS.back}</button><div><p data-workspace-subtitle></p><h2 data-workspace-title></h2></div><button type="button" data-workspace-close aria-label="Close workspace and return to reader">${readerIcon('close')}</button></header>
      <div data-workspace-content></div>
    </aside>
    <nav class="aperture-overlay" id="apertureNav" aria-label="APERTURE navigation" aria-hidden="true">
      <div class="aperture-content">
        <div class="aperture-top">
          <div class="aperture-word">LUMIGLYPHICS / APERTURE <div style="font-size:10px;letter-spacing:0;margin-top:6px;font-weight:400;opacity:.65">The world is one tap away</div></div>
          <button type="button" class="aperture-close" data-action="aperture-close" aria-label="Close navigation">${APERTURE_ICONS.close}</button>
        </div>
        <div class="aperture-title">Where to<br><i>next?</i></div>
        <div class="aperture-links">
          <button type="button" data-aperture-route="read" class="aperture-link"><span class="number">01</span><span>Read</span>${APERTURE_ICONS.book}</button>
          <button type="button" data-aperture-route="world" class="aperture-link"><span class="number">02</span><span>World Lens</span>${APERTURE_ICONS.world}</button>
          <button type="button" data-aperture-route="character" class="aperture-link"><span class="number">03</span><span>Character folio</span>${APERTURE_ICONS.cast}</button>
          <button type="button" data-aperture-route="studio" class="aperture-link"><span class="number">04</span><span>Art studio</span>${APERTURE_ICONS.image}</button>
          <button type="button" data-aperture-route="history" class="aperture-link"><span class="number">05</span><span>History</span>${APERTURE_ICONS.history}</button>
          <button type="button" data-aperture-route="settings" class="aperture-link"><span class="number">06</span><span>Settings</span>${APERTURE_ICONS.settings}</button>
          <button type="button" data-action="cast-toggle" class="aperture-link" style="min-height:44px"><span class="number">07</span><span>Toggle cast portraits</span>${APERTURE_ICONS.cast}</button>
          <button type="button" data-action="quick-tuner" class="aperture-link" style="min-height:44px"><span class="number">08</span><span>Scene &amp; Look</span>${APERTURE_ICONS.settings}</button>
          <button type="button" data-action="quick-director" class="aperture-link" style="min-height:44px"><span class="number">09</span><span>Quick Director</span>${APERTURE_ICONS.image}</button>
          <button type="button" data-action="bookmark-toggle" class="aperture-link" style="min-height:44px"><span class="number">10</span><span>Bookmark passage</span>${APERTURE_ICONS.book}</button>
          <button type="button" data-action="skip-toggle" class="aperture-link" style="min-height:44px"><span class="number">11</span><span>Fast-forward / Skip</span>${APERTURE_ICONS.history}</button>
          <button type="button" data-aperture-route="chat" class="aperture-link"><span class="number">→</span><span>Back to Lumiverse chat</span>${APERTURE_ICONS.chat}</button>
        </div>
        <div class="aperture-foot"><span data-aperture-chapter>CURRENT SCENE</span><span>EVERY DETAIL HAS A PLACE</span></div>
      </div>
    </nav>
    <dialog data-reader-command aria-label="Find menus and settings"><form method="dialog"><header><h2>Find your way</h2><button type="submit" aria-label="Close menu search">${readerIcon('close')}</button></header></form><label>${readerIcon('search')}<input type="search" maxlength="120" placeholder="Search menus and settings…" aria-label="Search menus and settings" autocomplete="off"></label><div data-reader-command-results></div><p>Navigation only. Searching never starts generation.</p></dialog>`;
    shell.append(...Array.from(wrapper.childNodes));
    const q = <T extends Element>(s: string) => shell.querySelector<T>(s)!;
    this.header = q('[data-vn-reader-header]');
    const existingStrip = this.header.querySelector<HTMLElement>('[data-vn-world-strip]');
    const stripEl = existingStrip ?? document.createElement('div');
    stripEl.dataset.vnWorldStrip = '';
    stripEl.hidden = true;
    stripEl.setAttribute('aria-label', 'In-world time and weather');
    if (!existingStrip) this.header.append(stripEl);
    this.worldStrip = stripEl;
    this.panel = q('[data-vn-workspace]'); this.content = q('[data-workspace-content]');
    this.title = q('[data-workspace-title]'); this.subtitle = q('[data-workspace-subtitle]');
    this.closeButton = q('[data-workspace-close]');
    this.backButton = q('[data-workspace-back]');
    this.search = q('[data-reader-command]');
    this.input = q('[data-reader-command] input'); this.results = q('[data-reader-command-results]');
    this.apertureOverlay = q('.aperture-overlay');

    this.more = document.createElement('div'); this.more.dataset.readerMore = '';
    this.renderWorkspaceDestinations();
    const soundtrack=document.createElement('label');soundtrack.style.cssText='display:grid;gap:8px;margin-top:20px';const title=document.createElement('span');title.textContent='Soundtrack';this.musicPicker.setAttribute('aria-label','Soundtrack');this.musicPicker.style.cssText='min-height:44px;max-width:100%;font:inherit';const help=document.createElement('small');help.textContent='Choose from tracks already recorded for this reply. This never generates music.';soundtrack.append(title,this.musicPicker,help);this.more.append(soundtrack);this.setMusicTracks([],null);

    const signal = this.abort.signal;
    this.musicPicker.addEventListener("change",()=>this.onMusicSelection?.(this.musicPicker.value?this.musicTracks[Number(this.musicPicker.value)-1]?.url??null:null),{signal});
    this.closeButton.addEventListener('click', () => this.close(), {signal});
    this.backButton.addEventListener('click', () => this.goBack(), {signal});
    q('[data-reader-focus]').addEventListener('click', () => this.setFocus(this.shell.dataset.vnReadingFocus !== 'true'), {signal});
    q('[data-reader-search]').addEventListener('click', () => this.openSearch(), {signal});
    this.input.addEventListener('input', () => this.renderSearch(), {signal});
    this.input.addEventListener('keydown', event => {
      if (event.key === 'Enter') { event.preventDefault(); this.results.querySelector<HTMLButtonElement>('button')?.click(); }
      if (event.key === 'ArrowDown') { event.preventDefault(); this.results.querySelector<HTMLButtonElement>('button')?.focus(); }
    }, {signal});
    shell.addEventListener('keydown', event => this.keydown(event), {signal, capture: true});
    this.results.addEventListener('keydown',event=>{
      if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
      const buttons=Array.from(this.results.querySelectorAll<HTMLButtonElement>('button'));
      const index=buttons.indexOf(event.target as HTMLButtonElement);
      if(index<0)return;event.preventDefault();
      buttons[event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length]?.focus();
    },{signal});
    this.panel.addEventListener('click', event => event.stopPropagation(), {signal});
    this.panel.addEventListener('wheel', event => event.stopPropagation(), {signal, passive: true});

    // Topbar Actions
    q('[data-action="cast-toggle"]')?.addEventListener('click', () => {
      this.shell.dispatchEvent(new CustomEvent("lumiglyphics:cast-toggle", { bubbles: true }));
    }, {signal});
    q('[data-action="panels-toggle"]')?.addEventListener('click', () => {
      const panelLayer = this.shell.querySelector<HTMLElement>('[data-vn-panel-layer]');
      if (panelLayer) {
        panelLayer.dispatchEvent(new CustomEvent("lumiglyphics:panels-toggle", { bubbles: true }));
      }
    }, {signal});
    const voiceBtn = q('[data-action="voice-toggle"]');
    voiceBtn?.addEventListener('click', () => {
      const speechHost = this.shell.querySelector<HTMLElement>('.vn-speech-dock') || this.shell.querySelector<HTMLElement>('lumiglyphics-speech-dock') || this.shell.querySelector<HTMLElement>('[data-dock]');
      if (speechHost) {
        speechHost.dispatchEvent(new CustomEvent("lumiglyphics:speech-toggle", { bubbles: true }));
      } else {
        this.open('settings');
        this.onSettingsPage?.('speech');
        const settingsHost = this.shell.querySelector<HTMLElement>('[data-vn-settings]');
        settingsHost?.dispatchEvent(new CustomEvent("lumiglyphics:navigate", { detail: { page: "speech" } }));
      }
    }, {signal});
    this.shell.addEventListener('lumiglyphics:speech-state', (event: Event) => {
      const playing = Boolean((event as CustomEvent<{ playing?: boolean }>).detail?.playing);
      voiceBtn?.classList.toggle('speaking', playing);
    }, {signal});
    this.shell.addEventListener('lumiglyphics:open-voice-settings', (event: Event) => {
      const detail = (event as CustomEvent<{ field?: string; reopenDock?: boolean; focusSelector?: string }>).detail;
      const returnOpener = voiceBtn instanceof HTMLElement ? voiceBtn : undefined;
      this.open('settings', returnOpener);
      this.activeReturnAction = detail?.reopenDock
        ? () => this.onReopenSpeechDock?.(detail.focusSelector)
        : undefined;
      if (this.onOpenSettingsDestination) {
        this.onOpenSettingsDestination({ page: 'speech', field: detail?.field ?? 'speech:enable' }, { preserveDraft: true, fromExternalTool: true });
      } else {
        this.onSettingsPage?.('speech');
        const settingsHost = this.shell.querySelector<HTMLElement>('[data-vn-settings]');
        settingsHost?.dispatchEvent(new CustomEvent("lumiglyphics:navigate", { detail: { page: "speech", field: detail?.field, preserveDraft: true, fromExternalTool: true } }));
      }
    }, {signal});
    q('[data-action="studio-toggle"]')?.addEventListener('click', (event) => {
      this.open('artwork',event.currentTarget as HTMLElement);
    }, {signal});
    const chatExitBtn = q('[data-action="chat-exit"]');
    const handleChatExit = (event?: Event) => {
      event?.preventDefault();
      event?.stopPropagation();
      if (this.onExit) {
        this.onExit();
      } else {
        const exit = this.shell.querySelector<HTMLButtonElement>('[data-vn-exit]');
        if (exit) exit.click(); else this.close();
      }
    };
    chatExitBtn?.addEventListener('click', handleChatExit, {signal});

    // APERTURE Navigation triggers
    const openMenuBtn = q<HTMLButtonElement>('[data-aperture-open]');
    openMenuBtn.addEventListener('click', () => this.toggleAperture(true), {signal});
    const closeMenuBtn = q('[data-action="aperture-close"]');
    closeMenuBtn.addEventListener('click', () => this.toggleAperture(false), {signal});

    this.apertureOverlay.addEventListener('click', event => {
      const castBtn = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-action="cast-toggle"]') : null;
      if (castBtn) {
        this.toggleAperture(false);
        this.shell.dispatchEvent(new CustomEvent('lumiglyphics:cast-toggle', { bubbles: true }));
        return;
      }
      const tunerBtn = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-action="quick-tuner"]') : null;
      if (tunerBtn) {
        this.toggleAperture(false);
        this.shell.dispatchEvent(new CustomEvent('lumiglyphics:quick-tuner', { bubbles: true, detail: { opener: openMenuBtn } }));
        return;
      }
      const directorBtn = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-action="quick-director"]') : null;
      if (directorBtn) {
        this.toggleAperture(false);
        this.shell.dispatchEvent(new CustomEvent('lumiglyphics:quick-director', { bubbles: true, detail: { opener: openMenuBtn } }));
        return;
      }
      const bookmarkBtn = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-action="bookmark-toggle"]') : null;
      if (bookmarkBtn) {
        this.toggleAperture(false);
        this.shell.dispatchEvent(new CustomEvent('lumiglyphics:bookmark-toggle', { bubbles: true }));
        return;
      }
      const skipBtn = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-action="skip-toggle"]') : null;
      if (skipBtn) {
        this.toggleAperture(false);
        this.shell.dispatchEvent(new CustomEvent('lumiglyphics:skip-toggle', { bubbles: true }));
        return;
      }
      const link = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-aperture-route]') : null;
      if (!link) return;
      const route = link.dataset.apertureRoute;
      this.toggleAperture(false);
      if (route === 'read') this.close();
      else if (route === 'world') this.open('story',openMenuBtn);
      else if (route === 'character') this.open('character',openMenuBtn);
      else if (route === 'studio') this.open('artwork',openMenuBtn);
      else if (route === 'history') this.open('history',openMenuBtn);
      else if (route === 'settings') this.open('settings',openMenuBtn);
      else if (route === 'workspace') this.openMore(openMenuBtn);
      else if (route === 'chat') {
        if (this.onExit) {
          this.onExit();
        } else {
          const exit = shell.querySelector<HTMLButtonElement>('[data-vn-exit]');
          if (exit) exit.click(); else this.close();
        }
      }
    }, {signal});

    this.media = typeof window.matchMedia === 'function' ? window.matchMedia('(max-width: 760px)') : undefined;
    this.media?.addEventListener?.('change', this.onMedia);
    window.visualViewport?.addEventListener('resize',this.onViewportResize,{signal});
    window.visualViewport?.addEventListener('scroll',this.onViewportResize,{signal});
    window.addEventListener('resize',this.onViewportResize,{signal});
    this.syncViewport();this.syncReader();
  }

  private renderWorkspaceDestinations(): void {
    this.more.replaceChildren();
    const heroCard = document.createElement('div');
    heroCard.className = 'workspace-scene-card';
    heroCard.innerHTML = `<div class="micro">CURRENT SCENE</div>
      <h2 class="workspace-scene-title" data-workspace-scene-title>Active Scene</h2>
      <p class="workspace-scene-sub" data-workspace-scene-sub>Current passage</p>
      <button type="button" class="btn workspace-scene-cta">Resume reading <span>→</span></button>
      <div class="workspace-scene-orbit" aria-hidden="true"></div>`;
    heroCard.querySelector('button')?.addEventListener('click', () => this.close());

    const sectionHead = document.createElement('div');
    sectionHead.className = 'section-head';
    sectionHead.style.cssText = 'margin:20px 0 10px;font-weight:650;font-size:12px;';
    sectionHead.innerHTML = `Your destinations <span class="dim" style="opacity:0.75;font-size:10px;">EXPLORE YOUR STORY</span>`;

    const destGroup = document.createElement('div');
    destGroup.className = 'settings-menu';
    for (const d of destinations) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'settings-row';
      b.innerHTML = `${readerIcon(d.icon)}<span><b>${d.label}</b><small>${d.hint}</small></span>`;
      b.addEventListener('click', () => this.open(d.id, b));
      destGroup.append(b);
    }
    const note = document.createElement('p');
    note.style.cssText = 'font-size:10px;color:#8ba198;margin-top:20px;';
    note.textContent = 'Close returns to this passage. Back to chat leaves the reader.';
    this.more.append(heroCard, sectionHead, destGroup, note);
  }

  toggleAperture(forceOpen?: boolean): void {
    const isOpen = forceOpen !== undefined ? forceOpen : !this.apertureOverlay.classList.contains('open');
    if (isOpen) {
      this.apertureOverlay.classList.add('open');
      this.apertureOverlay.setAttribute('aria-hidden', 'false');
      this.apertureOverlay.querySelector<HTMLButtonElement>('[data-action="aperture-close"]')?.focus?.({ preventScroll: true });
    } else {
      const hadFocus = typeof document !== 'undefined' && this.apertureOverlay.contains(document.activeElement);
      this.apertureOverlay.classList.remove('open');
      this.apertureOverlay.setAttribute('aria-hidden', 'true');
      if (hadFocus) {
        this.header.querySelector<HTMLButtonElement>('[data-aperture-open]')?.focus?.({ preventScroll: true });
      }
    }
  }

  register(id: ReaderDestination, surface: WorkspaceSurface): void {
    this.lazyTools.delete(id);
    this.tools.set(id, surface);
    surface.element.dataset.vnWorkspaceTool = id;
    if(surface.hideAtHome)surface.element.hidden=true;
  }

  /** Register a workspace tool lazily so its DOM is only constructed on first open. */
  registerLazy(id: ReaderDestination, factory: () => WorkspaceSurface): void {
    this.tools.delete(id);
    this.lazyTools.set(id, factory);
  }

  private resolveTool(id: ReaderDestination): WorkspaceSurface | undefined {
    const existing = this.tools.get(id);
    if (existing) return existing;
    const factory = this.lazyTools.get(id);
    if (!factory) return undefined;
    this.lazyTools.delete(id);
    const surface = factory();
    this.register(id, surface);
    return surface;
  }
  get destination(): ReaderDestination | 'more' | null { return this.current; }
  isOpen(): boolean { return this.current !== null; }
  private rememberHome(element: HTMLElement): void {
    if (element.parentNode && !this.homes.has(element)) this.homes.set(element, {parent: element.parentNode, next: element.nextSibling});
  }
  private release(): void {
    const old = this.current;
    if (old && old !== 'more') {
      this.scroll.set(old, this.content.scrollTop);
      const tool = this.tools.get(old);
      tool?.leave();
      if(tool?.hideAtHome)tool.element.hidden=true;
      if (tool) { const home = this.homes.get(tool.element); if (home) home.parent.insertBefore(tool.element, home.next?.parentNode === home.parent ? home.next : null); }
    }
    this.content.replaceChildren();
  }
  goBack(): void {
    const currentTool = this.current && this.current !== 'more' ? this.tools.get(this.current) : null;
    if (currentTool?.back && currentTool.back()) return;
    const returnAction = this.activeReturnAction;
    this.activeReturnAction = undefined;
    if (this.historyStack.length > 0) {
      const prev = this.historyStack.pop()!;
      const returnTarget = this.opener;
      if (prev.destination === 'more') this.openMore(prev.opener ?? this.closeButton, false);
      else this.open(prev.destination, prev.opener ?? undefined, false);
      this.activeReturnAction = prev.onReturn;
      if (returnTarget && returnTarget.isConnected) {
        queueMicrotask(() => {
          if (returnTarget.isConnected && returnTarget.getClientRects().length && !returnTarget.closest('[hidden]')) {
            returnTarget.focus({ preventScroll: true });
          }
        });
      }
      returnAction?.();
    } else {
      this.close(!returnAction);
      returnAction?.();
    }
  }
  open(id: ReaderDestination, trigger?: HTMLElement, pushHistory = true): void {
    if (this.destroyed || this.changing || this.current === id) return;
    if (pushHistory && this.current && this.current !== id) {
      this.historyStack.push({ destination: this.current, opener: this.opener, onReturn: this.activeReturnAction });
      this.activeReturnAction = undefined;
    }
    if(this.shell.dataset.vnReadingFocus === 'true') this.setFocus(false);
    this.changing = true;
    try {
      this.pause(); this.opener = trigger ?? (id === 'artwork'
        ? this.header.querySelector<HTMLElement>('[data-action="studio-toggle"]')
        : this.header.querySelector<HTMLElement>('[data-aperture-open]'));
      this.release(); this.current = id;
      const d = destinations.find(d => d.id === id)!;
      this.title.textContent = id === 'story' ? 'World Lens' : d.label; this.subtitle.textContent = d.hint;
      this.panel.hidden = false; this.shell.dataset.vnWorkspace = id;
      this.panel.dataset.surface = id;
      this.onWorkspaceOpen?.();
      const tool = this.resolveTool(id);
      if (tool) { this.rememberHome(tool.element); this.content.append(tool.element); tool.element.hidden=false;tool.enter(); }
      else { const empty = document.createElement('p'); empty.dataset.workspaceEmpty = ''; empty.textContent = id === 'settings' ? 'Settings are available in the host’s Lumiglyphics settings tab.' : 'There is nothing available here at this reading position yet.'; this.content.append(empty); }
      this.content.scrollTop = this.scroll.get(id) ?? 0;
      this.syncReader(); this.closeButton.focus({preventScroll:true});
    } finally { this.changing = false; }
  }
  /** A tool's own close button should close its workspace, not a different destination. */
  toolClosed(id: ReaderDestination): void { if (!this.changing && this.current === id) this.close(); }
  setShowPanelsMenu(enabled: boolean): void {
    const btn = this.header.querySelector<HTMLButtonElement>('[data-action="panels-toggle"]');
    if (btn) btn.hidden = !enabled;
    this.shell.dataset.vnShowPanels = enabled ? 'true' : 'false';
  }
  private openMore(trigger: HTMLElement, pushHistory = true): void {
    if (this.destroyed || this.changing) return;
    if (pushHistory && this.current && this.current !== 'more') {
      this.historyStack.push({ destination: this.current, opener: this.opener, onReturn: this.activeReturnAction });
      this.activeReturnAction = undefined;
    }
    this.changing = true;
    try {
      this.pause(); this.opener = trigger; this.release(); this.current = 'more';
      this.title.textContent = 'Your workspace'; this.subtitle.textContent = 'Everything has a place';
      this.content.append(this.more);
      this.panel.hidden = false;
      this.shell.dataset.vnWorkspace = 'more';
      this.panel.dataset.surface = 'workspace';
      this.syncReader();
      this.closeButton.focus({preventScroll:true});
    }
    finally { this.changing = false; }
  }
  close(restoreFocus = true): void {
    if (this.changing || !this.current) return;
    this.historyStack = [];
    this.activeReturnAction = undefined;
    this.changing = true;
    try {
      this.release(); this.current = null; this.panel.hidden = true; delete this.shell.dataset.vnWorkspace;
      this.toggleAperture(false);
      this.syncReader();
      if (restoreFocus) { if (this.opener?.isConnected && this.opener.getClientRects().length && !this.opener.closest('[hidden]')) this.opener.focus({preventScroll:true}); else this.focusReader(); }
      this.opener = null;
    } finally { this.changing = false; }
  }
  setFocus(enabled: boolean): void {
    this.close(false); this.shell.dataset.vnReadingFocus = String(enabled);
    const b = this.header.querySelector<HTMLButtonElement>('[data-reader-focus]')!;
    b.setAttribute('aria-pressed', String(enabled)); b.setAttribute('aria-label', enabled ? 'Show navigation' : 'Focus reading'); b.title = enabled ? 'Show navigation' : 'Focus reading';
    b.querySelector('span')!.textContent = enabled ? 'Show navigation' : 'Focus';
    this.focusReader();
  }
  setMusicTracks(tracks:Array<{url:string;label:string}>,manual:string|null):void{this.musicTracks=tracks.slice(0,32);const automatic=document.createElement('option');automatic.value='';automatic.textContent='Follow story automatically';this.musicPicker.replaceChildren(automatic,...this.musicTracks.map((track,index)=>{const option=document.createElement('option');option.value=String(index+1);option.textContent=track.label.slice(0,160);return option;}));const selected=this.musicTracks.findIndex(track=>track.url===manual);this.musicPicker.value=selected<0?'':String(selected+1);this.musicPicker.disabled=!this.musicTracks.length;}
  setResume(model:ResumeCardModel|null):void {this.resumeCard.show(model);}
  setCaption(text: string): void {
    const el = this.header.querySelector<HTMLElement>('[data-reader-caption]');
    const strong = this.header.querySelector<HTMLElement>('[data-reader-caption-strong]');
    const heroTitle = this.more.querySelector<HTMLElement>('[data-workspace-scene-title]');
    const heroSub = this.more.querySelector<HTMLElement>('[data-workspace-scene-sub]');
    const footChapter = this.apertureOverlay.querySelector<HTMLElement>('[data-aperture-chapter]');
    if (text.includes("·")) {
      const parts = text.split("·").map(s => s.trim());
      const title = parts[0] || 'Current Scene';
      const sub = parts.slice(1).join(' · ') || 'Current passage';
      if (strong) strong.textContent = title;
      if (el) el.textContent = sub;
      if (heroTitle) heroTitle.textContent = title;
      if (heroSub) heroSub.textContent = sub;
      if (footChapter) footChapter.textContent = title.toUpperCase();
    } else {
      const title = text || 'Current Scene';
      if (strong) strong.textContent = title;
      if (el) el.textContent = 'Visual novel';
      if (heroTitle) heroTitle.textContent = title;
      if (heroSub) heroSub.textContent = 'Current passage';
      if (footChapter) footChapter.textContent = title.toUpperCase();
    }
  }
  setAttention(count: number): void {
    const studioBtn = this.header.querySelector<HTMLElement>('[data-action="studio-toggle"]');
    const badge = studioBtn?.querySelector<HTMLElement>('[data-reader-attention]');
    if (badge) {
      badge.hidden = count <= 0;
      badge.textContent = String(count);
      badge.setAttribute('aria-label', `${count} pictures need review`);
    }
    if (studioBtn) {
      if (count > 0) {
        studioBtn.dataset.attentionCount = String(count);
        studioBtn.setAttribute('aria-description', `${count} picture${count === 1 ? '' : 's'} need${count === 1 ? 's' : ''} review`);
      } else {
        delete studioBtn.dataset.attentionCount;
        studioBtn.removeAttribute('aria-description');
      }
    }
    const apertureStudio = this.apertureOverlay.querySelector<HTMLElement>('[data-aperture-route="studio"]');
    if (apertureStudio) {
      if (count > 0) apertureStudio.setAttribute('aria-description', `${count} picture${count === 1 ? '' : 's'} need${count === 1 ? 's' : ''} review`);
      else apertureStudio.removeAttribute('aria-description');
    }
  }
  private syncViewport():void {
    const viewport=window.visualViewport;
    if(!viewport){this.shell.style.setProperty('--reader-keyboard-inset','0px');return;}
    const rect=this.shell.getBoundingClientRect(),scale=rect.height>0?this.shell.clientHeight/rect.height:1;
    this.shell.style.setProperty('--reader-keyboard-inset',`${Math.max(0,rect.bottom-viewport.height-viewport.offsetTop)*scale}px`);
  }
  suspend():void {this.resumeCard.clear();if(this.search.open)this.search.close();this.close(false);}
  private syncReader(): void {
    const covered = this.isOpen() && Boolean(this.media?.matches);
    const vnRoot = this.reader.shadowRoot?.querySelector<HTMLElement>('[data-vn-root]');
    if (vnRoot) { if (this.isOpen()) vnRoot.dataset.vnWorkspaceOpen = 'true'; else delete vnRoot.dataset.vnWorkspaceOpen; }
    this.reader.inert = covered;
    for(const element of this.shell.querySelectorAll<HTMLElement>('[data-vn-panel-layer],[data-vn-speech-dock]'))element.inert=covered;
    if (covered) this.reader.setAttribute('aria-hidden', 'true'); else this.reader.removeAttribute('aria-hidden');
    const studioBtn = this.header.querySelector<HTMLElement>('[data-action="studio-toggle"]');
    studioBtn?.setAttribute('aria-expanded', String(this.current === 'artwork'));
    const activeRoute = this.current === 'story' ? 'world' : this.current === 'artwork' ? 'studio' : this.current === 'more' ? 'workspace' : (this.current ?? 'read');
    for (const link of this.apertureOverlay.querySelectorAll<HTMLElement>('[data-aperture-route]')) {
      if (link.dataset.apertureRoute === activeRoute) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
  }
  private keydown(event: KeyboardEvent): void {
    if (event.defaultPrevented) return;
    const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
    // Native confirmations/search own their Escape and focus handling.
    if (path.some(node => node instanceof Element && node.tagName === 'DIALOG' && node.hasAttribute('open'))) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); event.stopPropagation(); this.openSearch(); return; }
    if(event.key==='Tab'&&this.current){this.wrapFocus(event,path[0]);return;}
    const inEditable = path.some(n => n instanceof HTMLElement && (['INPUT','TEXTAREA','SELECT'].includes(n.tagName) || n.isContentEditable));
    if (!inEditable && !event.ctrlKey && !event.metaKey && !event.altKey) {
      if (event.key === '/') {
        event.preventDefault();
        this.openSearch();
        return;
      }
      if (event.key === '[') {
        event.preventDefault();
        this.shell.querySelector<HTMLButtonElement>('[data-reader-focus]')?.click();
        return;
      }
      if (event.key === 'm' || event.key === 'M') {
        event.preventDefault(); this.toggleAperture(); return;
      }
    }
    if (event.key !== 'Escape') return;
    if (this.apertureOverlay.classList.contains('open')) { event.preventDefault(); this.toggleAperture(false); return; }
    if (this.current) { event.preventDefault(); event.stopPropagation(); const tool = this.current !== 'more' ? this.tools.get(this.current) : undefined; if (!tool?.back?.()) { if (this.activeReturnAction) this.goBack(); else this.close(); } }
    else if (this.shell.dataset.vnReadingFocus === 'true') { event.preventDefault(); event.stopPropagation(); this.setFocus(false); }
  }
  private wrapFocus(event:KeyboardEvent,active:EventTarget|undefined):void {
    const stops:HTMLElement[]=[];
    const visit=(root:HTMLElement|ShadowRoot):void=>{
      for(const element of root.querySelectorAll<HTMLElement>('*')){
        if(element.inert||element.closest('[inert],[hidden]'))continue;
        if(element.matches('button,input,select,textarea,summary,a[href],[tabindex]')&&element.tabIndex>=0&&!element.matches(':disabled')&&element.getClientRects().length&&getComputedStyle(element).visibility!=='hidden'&&(!element.closest('details:not([open])')||element.tagName==='SUMMARY'))stops.push(element);
        if(element.shadowRoot)visit(element.shadowRoot);
      }
    };
    visit(this.shell);
    if(event.shiftKey&&active===stops[0]){event.preventDefault();stops.at(-1)?.focus();}
    else if(!event.shiftKey&&active===stops.at(-1)){event.preventDefault();stops[0]?.focus();}
  }
  openSearch(): void {
    if (this.destroyed || typeof this.search.showModal !== 'function' || this.search.open) return;
    this.pause(); this.input.value = ''; this.renderSearch(); this.search.showModal(); this.input.focus();
  }
  private renderSearch(): void {
    this.results.replaceChildren();
    const commands: Array<{label: string; hint: string; keywords?: string; action: () => void}> = destinations.map(d => ({label: d.label, hint: d.hint, action: () => this.open(d.id)}));
    if (this.onSettingsPage) for (const page of SETTINGS_PAGES) commands.push({label: `Settings · ${page.title}`, hint: page.description, keywords: page.id==='appearance'?'resize resizing text box dialogue opacity scale size themes overlay image-first':page.id==='reading'?'auto autoplay speed skip tooltips references':page.id==='css'?'stylesheet theme custom styling':page.id==='connections'?'setup providers api model services':page.id==='speech'?'voice audio tts playback':'', action: () => { this.open('settings'); this.onSettingsPage?.(page.id); }});
    commands.push({label: 'Focus reading', hint: 'Hide navigation; Escape restores it', action: () => this.setFocus(true)});
    const term = this.input.value.trim().toLocaleLowerCase();
    for (const cmd of commands.filter(c => `${c.label} ${c.hint} ${c.keywords??""}`.toLocaleLowerCase().includes(term))) {
      const b = document.createElement('button'); b.type = 'button'; const title = document.createElement('span'), hint = document.createElement('small'); title.textContent = cmd.label; hint.textContent = cmd.hint; b.append(title, hint);
      b.onclick = () => { this.search.close(); cmd.action(); }; this.results.append(b);
    }
    if (!this.results.childElementCount) { const p = document.createElement('p'); p.textContent = 'No matching menus. Try “text”, “images” or “connections”.'; this.results.append(p); }
  }
  destroy(): void {
    if(this.destroyed)return;
    this.close(false); if (this.search.open) this.search.close(); this.destroyed = true;
    this.resumeCard.destroy();
    this.abort.abort(); this.media?.removeEventListener?.('change', this.onMedia); this.reader.inert = false; this.reader.removeAttribute('aria-hidden');
    for(const element of this.shell.querySelectorAll<HTMLElement>('[data-vn-panel-layer],[data-vn-speech-dock]'))element.inert=false;
    this.header.remove(); this.panel.remove(); this.search.remove(); this.apertureOverlay.remove(); this.tools.clear(); this.lazyTools.clear(); this.homes.clear();
  }
}
