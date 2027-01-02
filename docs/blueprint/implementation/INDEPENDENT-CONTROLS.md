# Independent settings and reader controls

This supplements the [config route crosswalk](config-route-crosswalk.csv). Route IDs refer to pages in src/frontend/settings/routes.ts. Identifiers below locate the existing owner. A search result can focus a command without running it.

| Existing route or surface | Control or command | Owner or selector | Migration |
| --- | --- | --- | --- |
| reset | Safe share | data-export-settings | Search action safe-export. Preserve omitted private fields. |
| reset | Private backup | data-export-private-backup | Search action private-backup. Keep separate from safe sharing. |
| reset | Restore settings | data-import-settings and hidden data-import-settings-file | Search action settings-import. Keep the file picker and validation under the existing button. |
| reset and home | Rescan lore | data-cleanup-lore and data-cleanup-lore-home | Search action rescan-lore focuses the reset-page control. Preserve manual or locked lore. |
| reset | Reset defaults | data-reset | Retain the current reset handler and search group. |
| reset and home | Show guide, start and skip setup | data-show-setup and home setup panel | Search can reveal the reset-page button. The working setup flow stays in place. |
| filtering | Preview on current reply | data-try-text-filter | Search action filter-preview. Use existing preview. |
| filtering | Suggest classification | data-suggest-text-filter | Keep the existing row and action. Search does not invoke classification. |
| filtering | Copy preset guide | data-copy-preset-guide | Search action preset-guide opens the disclosure and focuses Copy. |
| parameters, CSS and advanced editors | Save, discard, stay, save and leave | data-apply, data-discard and the data-leave-dialog controls | Contextual. Preserve validation and draft guards. Exclude global shortcuts that could bypass them. |
| style and template editors | Choose style or template, edit, save, undo/discard | Existing style controls and template editor | Preserve IDs and per-editor draft guards. Nested actions stay with the selected record. |
| characters | Open Character Folio and World Lens | data-open-folio and data-open-world-lens | Search actions character-folio and world-lens focus the existing entry points. |
| characters | Switch Characters/Places | data-entity-tab | Preserve current selected entity and guard before switching. |
| characters | Edit canonical name, appearance, outfits and portrait | cast-art.ts, data-cast-setup-name and data-cast-page | Keep user-authored values in their existing stores. Record-specific actions stay in the gallery. |
| characters | Search, reload, remove a place, reset place library | location-art.ts, data-place-search, data-art-refresh, data-art-forget-place, data-art-reset | Keep in Places. Destructive actions retain their existing confirmation UI. |
| music | Import music, scan library | data-import-audio and data-scan-audio | Keep host import availability and existing panel. |
| music | Audition and apply tracks | Current music library controls | Keep local previews and assignment behavior. No new background requests. |
| speech | Enable, profile/voice, autoplay, delivery, volume and load profiles | speech/settings-ui.ts, speech field list in routes.ts | Keep exact speech field destinations and same voice store. Profile/voice choices depend on host state. |
| speech | Cast voice overrides | Speech section opened from cast artwork | Preserve return to the originating Cast entry. |
| connections | Refresh lists | data-refresh-connections | Contextual. Keep listing independent of provider testing. |
| context | Tracker mapping and companion refresh | data-tracker-mount and data-sources-mount | Keep controls inside their existing context editor. Preserve manual mappings. |
| rules | Condition and action operands, priority, enable, scope, save and simulate | presentation-rules.ts, data-cond-val, data-target, data-priority, data-preference-enabled, data-preference-save and data-sim-results | Per-rule. Keep current priority, scope, validation and test actions. |
| reader | Restore chrome, step, continue, passage picker, backlog and return | stage-markup.ts, data-vn-clean-restore, data-vn-step-left/right, data-vn-continue, data-vn-passage-picker and data-vn-backlog-return | Preserve with Read shell. Progress and selected history remain reader state. |
| reader | Reply, send, authored choice and RPG choice | stage-markup.ts, data-vn-inline-composer, data-vn-inline-send, data-vn-choice-list and data-vn-game-choices | Retain all composer paths and RPG separation. Command execution remains explicit. |
| Artwork Studio, Advanced | Person or outfit, camera or framing, edit wording, another image | studio.ts, data-picture-corrections and data-correction-goal | Correction buttons focus existing editors or the existing primary action. Opening them does not dispatch. |
| Artwork Studio, Advanced | Character or environment, ensemble member, roster, appearance and scoped preview | studio.ts, data-recovery | Preserve picture-only correction by default and the separate named appearance-save choice. |
| Artwork Studio, Picture and Scene | Retry or regenerate saved picture, retry unfinished, clear queue | studio.ts, data-queue-retry and data-retry-queue | Keep the existing explicit quick request and scoped queue. Picture explains that quick retry skips draft wording and review. |
| Reader document chip and World Lens | Read revealed text, Back, resume dialogue | vn-stage.ts data-vn-doc-pill, dossiers.ts openDocumentById | Current beat opens its visible document. Earlier beats and replaced sources do not expose later text. |
| picture lightbox | Compare, face/outfit references, keepsake, fit, and prompt info | fullscreen-lightbox.ts, data-action values compare, face-ref, outfit-ref, keepsake, zoom-toggle, info-toggle | Keep associated with the active image. No broad search results for private content. |

Dynamic item actions and overflow need a state-by-state walkthrough before moving their owning surface. This inventory records known destinations and contextual exclusions. It does not certify that every action is available under every provider, chat state or host permission.

## Reader overflow routes to preserve in PR 02

The APERTURE menu in src/frontend/stage/reader-workspace.ts owns these current routes. The shell migration can reuse the registered workspace destinations and keep each command reachable by its visible name.

| Current label | Dispatch or workspace | Preservation check |
| --- | --- | --- |
| Read | Close active workspace | Restore the invoking beat and reader focus. |
| World Lens | story | Keep visible documents, references and their previous filter or focus. |
| Character folio | character | Keep the selected character and draft protections. |
| Art studio | artwork | Keep selected picture, request and draft. Opening is local. |
| History | history | Keep the selected reply and saved reading position. |
| Settings | settings | Keep search return and embedded Back. |
| Back to Lumiverse chat | Host exit callback, with local exit fallback | Preserve unsent reply and host return behavior. |
| Skip | lumiglyphics:skip-toggle | Preserve existing skip scope and state. The menu action and reader Skip button use the same behavior. |

Quick Director is wired separately through the lumiglyphics:quick-director event. It stays available as its current tool during the shell migration. World Lens, Folio, and Studio remain distinct destinations even when a new shell links to them from a shared top-level navigation.
