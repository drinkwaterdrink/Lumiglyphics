# Lumiglyphics • The experience and how to build it

**Expanded edition 2.0 · January 2, 2027 · Product specification and engineering roadmap**

This is the full handoff. Read Part I before planning code. Part II describes how the features work together. Part III retains the underlying engineering plan, branch baseline, implementation stages and release checks. The settings map is embedded at the end. A coding agent can work from this Markdown alone.

**What success feels like.** I open an ordinary roleplay chat on my phone, pick how much artwork and sound I want and start reading. The novel remembers who is in the room and what changed. It gives important moments room to breathe. I can follow a side character, inspect a clue or correct a picture without losing my place. Tomorrow I switch presets. My world is still there.

**The owner’s choices.** Adaptive integration, cinematic-first Hybrid, optional sprites, configurable automation, persistent functional objects, rich creative generation, included music and effects, separate usage budgets, strict continuity for established facts, optional deep discovery tracking and authorized story feedback. Future Game Master is separate. The proposed rehearsal expansion is excluded. Existing rehearsal remains reachable. Reorganize confusing menus freely while retaining their working capabilities.

**How to read these decisions.** Those choices are requirements. Proposed names, numerical limits, rankings, designs and example defaults are starting points for testing. The scenes below are fictional acceptance examples, never facts to inject into other stories. The engineering baseline is pinned to the earlier review, with no claim that the branch has remained unchanged. This document describes work to implement.

## Part I · Feature guide and coverage

Use the feature numbers in issues, commits, test names and demo notes. A feature is complete when the reader can perform its central action, it works without a custom preset, and its failure case degrades safely. For each feature show one successful example, one conflicting or incomplete input and one recovery. A setting, schema or screenshot alone does not establish completion.

| Original request | Detailed walkthroughs |
|---|---|
| 1 · Visual DNA synchronization | F03, F04, F05, F07 |
| 2 · Stella and the universal cinematic director | F03, F08, F09, F10 |
| 3 · Scene Card and spatial intelligence | F06, F07, F12 |
| 4 · Automatic clothing changes | F04, F05 |
| 5 · Expressions and optional reusable sprites | F11, F18 |
| 6 · Rich interactive objects and additional skins | F13–F15, Part II |
| 7 · Secrets and character knowledge | F04, F11, F19, F20 |
| 8 · Dynamic music, sound, effects and pacing | F16–F18, Part II |
| 9 · Evolving codex and investigation board | F19, F20 |
| 10 · Intelligent illustration spending | F01, F08–F10 |
| All five requested extras | F03 compatibility, F07 inspector, F08 focus, F09 callbacks, F12 environment |
| Mobile overhaul, quality and automation | F01, F02, Part II, engineering sections 03 and 06 |
| Optional story integration and eventual game replacement | F21, Part II, engineering section 10 |


### F01 · Read uninterrupted, stay in control

**Delivery stages 01–02, 05**

*Let me choose how involved I want to be once, then forget the machinery while I read.*

**What the reader experiences**

On a phone, reopen a chat halfway through a conversation. The previous picture and reading position return immediately. A small progress indicator shows that the next picture is being prepared. Continue reading while it finishes. If it arrives after you leave the scene, it belongs in that scene’s history and must never interrupt the new scene.

**Implementation behavior**

Offer Read only, Cinematic, Classic VN and Hybrid under Presentation. Keep quality, automation and presentation independent. Example combination for the owner is Hybrid with full scenes favored, sprites off, Immersive quality, local effects automatic, and paid work automatic only inside approved caps. One persistent pause control stops new jobs across subsystems. When a limit is reached, hold the last appropriate artwork or use a neutral backdrop. Show a quiet status with an explanation available on demand.

**What would miss the point**

A “full auto” toggle that also sends story choices, an approval modal every few paragraphs, or a loading screen that makes the text wait for art.

**Acceptance scene**

Start in airplane mode, restore network, reach the image cap, then continue three beats. Reading never stops. On reconnect, old queued illustrations cannot spend the new allowance automatically.

### F02 · Every control has a visible home

**Delivery stages 01–02**

*Make common actions obvious while retaining the depth of a creative workstation.*

**What the reader experiences**

The reader wants to change a coat. Tap Direct, then Aleister’s outfit chip. The sheet displays the observed coat, source and scope. Correct it and return to the exact line. To change how outfit changes are detected in future, use the labelled Wardrobe settings link in the same sheet.

**Implementation behavior**

Use the top part of each sheet for the current decision and main action. Below it show related controls and an expandable explanation. At 360 px use a single column, sticky actions and readable labels. Avoid nested horizontal tab strips. Keep a persistent All tools entry for less frequent commands. Search “clothes”, “wrong outfit” or “wardrobe” to reach the same destination. Support pinning a command beside Direct. Include a local change log with Undo and a filtered list of overrides.

**What would miss the point**

Seven beautiful category cards that lead back into the same long form, or a critical command available only through a tiny gear or a long press.

**Acceptance scene**

Give a new reader three tasks without instructions. Find saved location artwork, turn off discovery tracking and change one image’s subject. Record the observed path, mis-taps and any dead ends. A shortcut passes only when it reaches a functioning control.

### F03 · Preset compatibility that explains itself

**Delivery stages 04, 13**

*Let me move between ThreadBear, Vexa, a sealed preset and ordinary prose in one chat without resetting the cast or maintaining separate editions.*

**What the reader experiences**

ThreadBear supplies an outfit in its Scene Card. The next turn uses a plain preset and says only “she pulled the hood up.” Preserve her known jacket and mark its hood raised. Later Vexa supplies a matching outfit. The inspector shows which source supplied each detail and when.

**Implementation behavior**

Inspect actual outputs per capability. Show rows for cast, wardrobe, positions, expression, lore, choices, documents, camera, sound and private notes. Example row: Wardrobe · Native last turn · Inferred now · Hood raised · Show evidence. Offer Auto, Prefer native, Local only and Ignore for the selected source where meaningful. Explain whether a missing capability can be recovered locally, requires an authorized analysis call, or needs a compatible host hook. Clear preset-specific detector history on switch while preserving story facts. Test against synthetic samples without sending the current story anywhere.

**What would miss the point**

A preset-name badge saying “100% compatible” with no evidence, or treating every missing tag as a request for a new model call.

**Acceptance scene**

Run the same scenario with three adapters and one malformed card. Compare visible actors, state changes, source labels, spending and prompt additions. A malformed location must not discard a valid outfit.

### F04 · Bidirectional visual continuity

**Delivery stages 04, 06, 13**

*The story can remember the same visible details as the artist, including the player’s appearance, without copying an entire character database into every reply.*

**What the reader experiences**

Aleister has a locked facial scar and normally wears a black blazer. In this scene he lends the blazer to Mira. The artist draws Mira holding it, and authorized story feedback mentions the transfer. Neither person’s default wardrobe changes permanently.

**Implementation behavior**

Build the digest from active people, locks relevant to the shot and confirmed recent changes. Keep identity, worn clothes, held clothes and scene positions separate. Provide a preview showing exactly what would be sent to the writer, when and why. Let the reader exclude an actor or field. Prevent loops by marking injected facts as previously known until corroborated by new narrative events. In native integrations use the existing macros and avoid repeating their contents in automatic instructions.

**What would miss the point**

Every character in the Folio gets inserted into every chat, or an AI-generated picture silently becomes proof that someone changed clothes.

**Acceptance scene**

Put the player at position 14 in a library and mention only two active people. Both required subjects survive a tight prompt budget. No private description or unrelated character enters the digest.

### F05 · Wardrobe and physical continuity

**Delivery stages 06–07**

*Clothes should behave like objects in the world. Removing, carrying, damaging, lending and replacing something are different events.*

**What the reader experiences**

A character walks into the rain, gives a friend her scarf, hangs her wet coat beside the door and sits down. In the next picture the friend holds the scarf, the coat is on the hook and her hair is damp. After an explicit time skip the wetness can be reconsidered. The scarf does not return by itself.

**Implementation behavior**

Use independent garment instances with owner, wearer, holder, location, layer, condition and evidence. Treat a mention of a uniform in dialogue as weak evidence. Apply changes at the specific beat. Show outfit history in Folio, with “why did this change?”, “until changed”, “this scene” and “make default”. When the item is outside the frame retain its location without drawing it. If a new card says “usual attire” after a definite transfer, show a conflict until evidence resolves it.

**What would miss the point**

Replacing the whole outfit on every turn, treating an unseen accessory as removed, or binding wetness permanently to character DNA.

**Acceptance scene**

Regenerate the transfer as a refusal. Return to the earlier swipe. The correct scarf holder, coat location and condition reappear independently in both branches.

### F06 · Spatial blocking and visible cast

**Delivery stages 06–08**

*The director needs to understand who exists, who is nearby, who is visible from this angle and who deserves the frame.*

**What the reader experiences**

Two students sit across a desk. A third person talks behind a shut door. An investigator is mentioned in a letter. Only the seated students belong in a two-shot. An over-the-shoulder angle may show one face and the other person’s shoulder.

**Implementation behavior**

Direct → Stage shows approximate anchors, actor chips and the current camera. Toggle Scene or Camera view to distinguish physical presence from framing. Move an actor with drag or labelled directional controls, rotate facing, assign a chair and indicate partial obstruction. Offer Auto, Include, Exclude and Subject per picture. If a requested subject cannot appear, explain the conflict and offer to change the angle. Let an explicit creative override create an alternate picture without rewriting canon.

**What would miss the point**

Using every proper noun as an on-stage person, spawning a distant caller or swapping world positions because the camera reversed.

**Acceptance scene**

Flip the camera twice, open the door and let the speaker enter. The world stays fixed while the projected cast changes at the right beat. The investigator never appears.

### F07 · Visual continuity inspector

**Delivery stages 07**

*Answer “why is this picture wrong?” at the moment the reader notices it.*

**What the reader experiences**

The second illustration loses Aleister. Tap the picture, Inspect, then Aleister. See the path from mention to cast selection, staging, reference selection, final prompt and resulting image. If the final prompt includes him, explain that the image may have omitted a requested subject. Do not claim to know what the model drew without image evidence.

**Implementation behavior**

Record each decision stage with a reason code and safe supporting text. Show absent, occluded, unresolved alias, missing reference, clipped during compression, provider unsupported and requested but unverified separately. Offer targeted fixes such as Bind alias, Include in shot, Restore locked detail or Select reference. Preview before/after differences and cost. Save corrections without regenerating. A paid redraw is a distinct operation with version history.

**What would miss the point**

A raw JSON viewer, a prompt-only editor or a single Regenerate button that cannot explain what went wrong.

**Acceptance scene**

Inject one failure at each stage. The displayed cause and suggested action must differ. Inspecting and saving a local override spend zero generation credits.

### F08 · Reader focus and the cinematic director

**Delivery stages 07, 09**

*Let the reader influence what the camera pays attention to without becoming the camera operator for every beat.*

**What the reader experiences**

During a noisy dinner the reader taps Mira and chooses Follow this scene. Someone else speaks. The director can hold on Mira’s interrupted movement and show her reaction. When she leaves, focus pauses. A later whispered mention does not pull her back into the room.

**Implementation behavior**

Use a visible focus chip with one shot, scene, sticky, two-person and clear options. Show whether it is active, paused or overridden. Rank reaction, action, object and establishing candidates for each beat. A valid explicit direction can outweigh recent camera history. Preserve a deliberate hold across several lines instead of manufacturing variation. Keep the speaker, viewpoint character and visual subject as separate IDs. A text-only reader can highlight the focused speaker without enabling illustrations.

**What would miss the point**

Centering every image on the same character, spending immediately on tap or changing who narrates the story.

**Acceptance scene**

Select a two-person focus with a hidden third speaker. Request an object insert next. The insert wins once, then the pair resumes without a duplicate charge.

### F09 · Cinematic callbacks and dramatic restraint

**Delivery stages 08–09**

*Make the presentation remember meaningful earlier images, including the value of leaving something unseen.*

**What the reader experiences**

On arrival, Aleister stands alone beneath the academy gate. Much later he returns with friends. Echo the low angle, central arch and empty foreground, now filled by his companions. Use current weather and clothing. A reader who has forgotten the first scene still sees a coherent image.

**Implementation behavior**

Save a composition record with location anchors, camera, color accents, subject slots and source frame. Allow Mark as callback from image history. Match only previously revealed, branch-valid frames with a genuine repeated motif. Rebind subject slots and current facts. Distinguish a deliberate callback from routine asset reuse in the inspector. If a visual reference contains a spoiler or obsolete identity, use a composition description instead. Offer Never, Rare, Auto and Pinned only.

**What would miss the point**

A similarity search that redisplays the old picture unchanged or spoils a person waiting behind a door at the start of a paragraph.

**Acceptance scene**

Return to the same gate on two branches. Only one branch met the friends. Both may echo the composition. Only one may include the group.

### F10 · Illustration pacing and value

**Delivery stages 05, 09**

*Spend on memorable moments. Let routine dialogue breathe and let the user choose how richly a story is illustrated.*

**What the reader experiences**

With one picture left, a reply includes a familiar room, three short lines and a major discovery. The director holds the current room and waits for the discovery. If the discovery works better as a document, show that instead and save the credit.

**Implementation behavior**

Plan over the available completed reply while restricting presentation to revealed beats. Distinguish hard caps from soft pacing preferences. Show “held because composition repeats” or “reserved for a later beat” without identifying the reveal. Permit Never auto-generate, Sparse, Balanced, Rich and Custom. Reuse must satisfy actual scene state. If the user reads past a pending shot, cancel queued work or file completed art quietly. Deduct actual usage even when an image arrives late.

**What would miss the point**

Always spending the maximum, always illustrating the first paragraph or treating an importance score as permission to bill.

**Acceptance scene**

With two eligible beats racing for one remaining reservation, admit only one. Keep the reason inspectable. When both are weak, admit neither.

### F11 · Expression intelligence and optional sprites

**Delivery stages 06, 09, 14**

*Make characters feel responsive in full-scene images. A sprite is an optional reusable character cutout layered over a separate background, useful for conversations with many expression changes.*

**What the reader experiences**

Mira keeps a polite expression while nervously bending a paper clip. In Cinematic mode, the director can choose a close-up of her hand. In Classic VN, her neutral sprite shifts to a strained smile. In Hybrid with sprites disabled, the camera stays on the current illustration or a portrait.

**Implementation behavior**

Offer per-character expression sets, neutral fallback, left/right placement, entrance and exit, scale, speaker emphasis and separate switches for portraits and sprites. Check outfit and viewpoint compatibility. Do not paste cutouts over full illustrations already depicting the same actor. Avoid cutouts for complex contact, perspective changes and action. If no art exists, keep reading with the current backdrop. Use visible delivery cues for speech only when supported by the selected voice service.

**What would miss the point**

Turning secret fear into an exaggerated frightened portrait, or forcing a sprite creation workflow on an illustration-only reader.

**Acceptance scene**

Disable sprites and remove all sprite assets. Facial cues, camera decisions, dialogue styling and ordinary image references continue working. No sprite-specific generation is queued.

### F12 · Environmental memory and revisits

**Delivery stages 08**

*Locations should retain the consequences of the story, including ordinary details the reader cares about.*

**What the reader experiences**

A dorm window breaks, someone tapes cardboard over it and a book is left under the bed. After a trip across campus the room still has cardboard over the window. The hidden book exists but is not visibly labelled. A later repair changes future visits without rewriting earlier images.

**Implementation behavior**

Separate location structure, anchored objects, durable changes, visit conditions and transient effects. Link rooms through Atlas. Provide Places → Changes since last visit with visible evidence and corrections. Distinguish “gone”, “moved”, “not currently visible” and “unknown”. Track whether an earlier backdrop remains reusable. If the old backdrop contradicts a confirmed change, select a different crop, a neutral hold or request a new view within budget.

**What would miss the point**

Generating an unrelated room every visit or treating every mention of rain as permanent weather.

**Acceptance scene**

Visit two different dorms called Room 3. Break only one window. Check the map, background eligibility and earlier history for both.

### F13 · Persistent objects and bespoke HTML

**Delivery stages 11, 14**

*A phone, book or computer should feel like an object the character owns. The reader can put it away, reopen it later and discover changes without losing the earlier contents.*

**What the reader experiences**

Open a confiscated phone. The lock screen shows two notifications. A message opens a thread. A photo opens in a viewer. The sender links to an already discovered profile. Back returns to the same message. Later a third notification arrives, while the two earlier messages remain available.

**Implementation behavior**

Give each object a stable ID, owner, type, state revision, available views and known contents. Persist the data independently of its skin. Native mode handles ordinary interfaces, Enhanced adds AI-authored details, Bespoke allows elaborate sandboxed HTML and CSS, Adaptive chooses per object. Let the reader pin Bespoke for a particular artifact, select richer generation, request expansion of one page or keep the author’s supplied layout. Reuse the object’s visual language across turns. Cache generated pages and apply patches to changed sections only. A generated draft cannot invent confirmed clues.

**What would miss the point**

A new screenshot of a phone every turn, controls that look tappable but do nothing, or a five-tab requirement for a two-line receipt.

**Acceptance scene**

Open a phone, follow two links, close it, reload, return and receive a message. Preserve thread, scroll, unread state and branch, with zero new calls for previously stored pages.

### F14 · Meaningful interactions and the black market

**Delivery stages 11, 13**

*Browsing fiction should feel immediate. Taking a consequential action should be deliberate and respected by the story.*

**What the reader experiences**

Browse listings, compare two relics, check a seller’s prior messages, inspect a seal and place an offer. A sheet shows the item, price, available balance if known, and “Offer 120 credits to the seller”. The user edits the wording. Until the story accepts it the offer says Pending. If another buyer wins, the item never enters inventory.

**Implementation behavior**

Distinguish local actions (open, flip, filter, zoom, highlight), content requests (illustrate, expand, translate), story intents (offer, reply, travel, equip) and future rules transactions. Display a cost before a billable content request when review is enabled. Tie every intent to object ID, revision, branch and nonce. If the price changes, refresh the preview and require fresh confirmation. Use only in-story currencies. A local read receipt does not tell an NPC that a message was read unless explicitly integrated.

**What would miss the point**

Committing a purchase on a tab click, treating the dynamic HTML as a trusted application, or letting a rejected purchase disappear without explanation.

**Acceptance scene**

Double-tap Buy, lose connectivity and reopen. There is one pending offer. With story feedback disabled the reader can still browse, copy an action or cancel. A regenerated refusal leaves the original branch intact.

### F15 · A skin library with behavior

**Delivery stages 11, 14**

*Each family needs a distinct way of revealing information. A change of background texture alone is insufficient.*

**What the reader experiences**

A newspaper has columns, clippings and dates. A grimoire has facing pages and marginalia. A student portal has a timetable and messages. A terminal offers a history and a few safe commands. Their navigation should feel different while Back, text size, accessibility and saved position remain predictable.

**Implementation behavior**

Build reusable components for lists, threads, side-by-side comparison, search, zoom, sequential pages, keyed annotations, maps and version history. Compose them into the skin catalog below. Allow art-directed visual layers, motion, wear, alternate faces, UV-style reveals and hidden details only where they make sense. Respect the selected effects preferences. Give every exposed interaction an actual state change or visibly disable it with a reason. Offer a text view with the same revealed facts.

**What would miss the point**

Twenty skins that render the same generic dashboard with different colors or an interactive puzzle whose answer is already visible in its HTML source.

**Acceptance scene**

A phone and a folded letter render the same message in distinct layouts. Both fit the phone width, have a readable fallback and prevent early access to undiscovered data.

### F16 · Soundscapes that react to the room

**Delivery stages 10**

*The environment continues through the scene, responds to changes and goes quiet when silence would be more powerful.*

**What the reader experiences**

Rain is muffled behind a library window. Opening it raises and brightens the rain. People leave and whispers thin out. A chair scrapes nearby. The room tone continues under the next three paragraphs without restarting. Closing the window reverses the filter. A door bang plays once, at the exact revealed beat.

**Implementation behavior**

Separate continuous beds, weather, occupancy, occasional sounds, close foley and score. Use spatial anchors when available with a center/mono fallback. Give each layer fade time, level, probability, cooldown and variant history. Prioritize explicit events over random decoration. Narrated “there was no knock” must never trigger a knock. Narrated memories and hypothetical events do not change the live room. Provide per-layer audition, isolate, replace, mute, lock to location and reset.

**What would miss the point**

A single looping rain file that changes abruptly on each message or random effects that falsely imply an intruder.

**Acceptance scene**

Skip forward ten beats, rewind, resume TTS and leave the reader. No burst of skipped effects, doubled ambience, lingering ducking or detached audio remains.

### F17 · An original score with memory

**Delivery stages 10, 14**

*Music should support ongoing arcs. An ordinary conversation can stay musically stable. A reunion can bring back a familiar motif in a different form.*

**What the reader experiences**

The academy gate theme begins as a spare three-instrument arrangement on arrival. At the reunion, the same original motif returns with a warmer arrangement. Later, during an investigation, only the rhythm remains. Nobody hears the theme of a concealed antagonist before the story reveals them.

**Implementation behavior**

Give each cue a family, scene use, compatible stems, phrase boundaries, loop region, intensity, licensing record and variants. Affinity can be attached to a location, faction, actor, relationship, arc or mystery. Rank context, continuity, user pin and recent repetition. Default to holding music across weak mood fluctuations. Offer library search, preview, pin, never play, import, per-story palettes and an explanation of selection. Support original offline assets at first launch, procedural layers and authorized optional generation. Preserve silence as a deliberate scene choice.

**What would miss the point**

A mood classifier that restarts music after each sentence, a folder of empty placeholders or a feature that requires a paid connection before it can make sound.

**Acceptance scene**

On a clean offline install, play an included score, simultaneous ambience and a one-shot. With TTS active speech remains clear. A hidden character’s theme is absent from playback and reader-facing queue labels.

### F18 · Coordinated effects, narration and timing

**Delivery stages 09–10**

*Camera, text, motion, voice and sound should agree on the same dramatic moment without becoming distracting.*

**What the reader experiences**

An elevator loses power. Hold the image, let the motor wind down and soften the lighting. The reader advances to the emergency light coming on. Introduce a muted red wash. A short sound follows the actual latch opening. The subtitles remain legible throughout.

**Implementation behavior**

Schedule cues against beat reveal and optional word alignment from supported narration. If precise timing is unavailable, fire at the beat boundary. Never speed past unread text to finish an animation. Separate scene-wide environment from single impacts. Offer effect families, intensity, frequency, motion safety and preview. Preserve expressive dialogue styles and supported vocal tags. Strip markup before speech where unsupported. Use available TTS mappings without forcing a different voice provider. Ensure the same whisper or impact is not performed twice.

**What would miss the point**

Simultaneous zoom, shake, sound and flashing every time a speaker raises their voice, or treating all capital letters as an emergency.

**Acceptance scene**

Read silently, then with narration and then with reduced motion plus captions. The same information is available in each mode. Autoplay, manual advancement and rapid skip stay synchronized.

### F19 · A discovery journal that can change its mind

**Delivery stages 12**

*Turn scattered tooltips into a navigable record of what the reader has learned and how reliable it is.*

**What the reader experiences**

At first Elias is a student. Later someone accuses him of smuggling. The Journal records an attributed allegation. A revealed document identifies him as an investigator. The earlier rumor stays in history with its source. A late identity reveal connects his alias only when appropriate.

**Implementation behavior**

Unify glossary, existing Chapter Codex, World Lens and Story DNA through stable entity IDs. Preserve the displayed term in the sentence exactly once. Tap for a definition, then expand for evidence, aliases, related people, images, documents, timeline and Jump to source. Give uncertainty and conflicting reports visible labels. Add “show what I knew here” for rereads. Keep a bookmark distinct from a confirmed fact. Include a manual split when two similarly named characters were merged.

**What would miss the point**

A keyword dictionary that overwrites history, treats an accusation as canon or mixes facts from abandoned swipes.

**Acceptance scene**

Disprove the allegation, revisit the earlier turn and switch to a branch lacking the discovery. The journal changes appropriately and can still return the reader to their exact reading position.

### F20 · Investigation board, controls and privacy

**Delivery stages 03, 12**

*Make deep lore tracking valuable for a mystery and easy to switch off for a casual chat.*

**What the reader experiences**

Open a board linking a student, a merchant, a missing book and a library. Tap an edge to see who suggested the connection. Pin your own theory without telling the model. Then turn off relationship tracking while retaining location notes. Another chat can have tracking entirely disabled.

**Implementation behavior**

Visualize a small revealed neighborhood, with filter, pin, group, collapse, source and accessible list alternatives. Distinguish knows, claims, witnessed, owns and suspects. Separate each character’s knowledge from reader knowledge. Provide presets and individual controls for collection, enrichment, display, retention and feedback. On master Off stop the whole collection path including background calls. Offer keep/export/delete. Prevent leaks in retrieval, prompts, filenames, search counts, thumbnails, map edges, soundtrack labels, explanatory UI and debug output.

**What would miss the point**

Turning off a tab while the sidecar continues to collect information, or using an ominous musical motif to reveal an otherwise concealed relationship.

**Acceptance scene**

Use a hidden fact containing a unique synthetic canary. Assert absence from every public sink and outbound media request before revelation. Turn tracking off and verify zero new tracking writes and enrichment requests.

### F21 · Optional story feedback and future Game Master

**Delivery stages 13, 16**

*Today I want to steer my own story. Later I may want a rules-driven world that continues to act independently under permissions I choose.*

**What the reader experiences**

Ordinary mode can remind the story that the player already handed over a key. It cannot invent a burglary. In a later GM campaign, an approved faction clock can trigger a burglary attempt. The event log shows which rule, prior events and roll produced it. The story model narrates one resolved outcome.

**Implementation behavior**

Keep reading, author-provided choices, automatic choice suggestions, approved continuity context and GM resolution independently selectable. GM needs explicit rules ownership, typed actions, deterministic state transitions, NPC goals and constraints, clocks, inventory, economy, quests, relationships and visible consequences. Support narrative-only campaigns without mandatory stats. Make off-screen simulation and time advancement independent switches. Map legacy settings and preserve old campaign saves until migration has proved reversible. See the GM pilot below.

**What would miss the point**

A replacement RPG tab full of mandatory stats, a second competing game engine, or background AI deciding player actions in ordinary mode.

**Acceptance scene**

Turn GM off during a campaign. Existing records remain readable. No rolls, purchases, events or time advancement occur. Resume on a copied branch and reconcile pending events exactly once.

## Part II · How the pieces work together

### The vertical slice to demonstrate before expanding the catalog

Build a playable fixture with a plain-prose version, a ThreadBear-shaped version and a second structured format. Use the same character identities, choices and events. Disable all paid providers first. Re-run with mocked latency and then an approved live test budget. Do not show unrevealed beats in reader-facing debug UI.

| Beat | Reader experience | What the engine must prove |
|---|---|---|
| 1 · Arrival | The reader sees the library and hears quiet rain. An unobtrusive location chip appears. | Select one backdrop, start continuous layers, establish two people and a closed door. No model call to discover a room explicitly named. |
| 2 · Transfer | Aleister removes his blazer and hands over the letter. Only his hands and the envelope need a close-up. | Change wearer and holder at the correct beat. A final scene snapshot must not rewrite beat 1. |
| 3 · Hidden speaker | A voice sounds behind the door. Mira’s reaction receives the frame. | Treat the voice as nearby, identity unknown. Do not display a name, portrait or identifying sound cue. |
| 4 · Phone | The reader opens an auction listing, checks the seller and goes back. | Preserve app state. Opening, scrolling and Back cause no plot turn, spend or time advancement. |
| 5 · Choice | The reader prepares an offer, edits it and confirms. | A single intent enters the supported story path. No premature debit. Duplicated taps are harmless. |
| 6 · Reply | The seller declines. A clue links the seller to the library. | Resolve the pending action, retain money, record only the supported link and its source. |
| 7 · Exit | Switch to a plain preset. The camera cuts to the courtyard. | Rain changes acoustic character, focus suspends if its actor is absent, the library retains its damage. |
| 8 · Return | The camera echoes the earlier library composition. The missing letter is still gone. | Use updated scene state, a valid prior frame and branch-correct inventory. |
| 9 · Alternate swipe | On another branch Aleister kept the letter. | Rebuild only the affected descendants. No leaked sale, clue, notification, old soundtrack event or queued picture. |
| 10 · Resume | Restart the app with no internet. | Reopen the selected branch, last revealed beat and stored objects without another paid request. |

### What the AI is allowed to decide

| Question | Authority | How to handle uncertainty |
|---|---|---|
| Who has the letter? | Confirmed event in this branch, scoped correction or future GM | Keep the last known state and flag ambiguity |
| Is the holder visible? | Staging, camera and occlusion | Use a tighter composition or leave the subject unidentified |
| Which expression is visible? | Observed behavior in current beat | Neutral or existing portrait |
| Which picture deserves a credit? | Director within user policy | Hold, reuse or ask under review mode |
| What may an object reveal? | Revealed content and authorized discovery rules | Offer an examination action without inventing its outcome |
| Can the model receive a reminder? | Context permission, relevance and host support | Remain local |
| Can an AI-generated action change money? | Confirmed story outcome or authorized GM resolver | Pending intent only |

### A concrete mobile walkthrough

1. **First launch.** Show “Start reading” immediately. Under it, offer “Set up pictures and sound”. Existing chats retain preferences. Explain any missing provider on the affected feature. Never require configuring every integration to reach the novel.
2. **First choice.** Display four mode cards with one sentence and a local, static example. Cinematic fills the screen with art. Classic stages reusable actors. Hybrid varies presentation. Read only uses text. Selecting Hybrid reveals independent Portraits and Sprites controls.
3. **Set and forget.** Offer a single summary such as “Local effects automatic • 1 illustration per reply • ask before extra costs • no story submissions”. Show limits by provider and distinguish a ceiling from expected usage. Save to this chat or as a default. Show the exact changes before applying to other chats.
4. **While reading.** Full-bleed art, a readable dialogue area and a short progress bar. Auto-hide nonessential chrome. One tap brings back four labelled destinations. Pressing Back from a tool restores the same sentence, image and speech pause state. A delayed job status must never cover the reply box.
5. **Direct.** Top row shows the active shot and Auto/Paused. Next show visible cast with selected subject, camera and atmosphere. A short sentence explains the next decision. Below that, provide Inspect picture, Stage, History and Limits. Use expandable details for source evidence. Show the full tool list without requiring a picture to exist.
6. **World.** Start with recent people, places and objects, then provide visible links to all categories. A document opened from a glossary links back to the original passage. Secret-safe search applies before counting results. Empty categories explain how to populate them.
7. **Settings.** Search “song is too loud” to reach music volume and speech ducking. Search “stop spending” to reach Pause automation and Usage limits. Search “where did my outfit come from?” to reach continuity evidence. A helpful empty search includes related controls and All settings.
8. **When something fails.** If the image model times out, keep the story, explain whether billing is unknown, and offer details. If a connection is missing, deep-link to that specific setup page. Returning restores the interrupted task. Never make the user navigate from Home again.

### Native, enhanced and bespoke objects in practice

Choose the least expensive renderer that delivers the intended interaction. A user can explicitly favor custom rendering. High token usage is justified by new content, meaningful state, visual specificity or useful controls. Decorative repetition gets no preference. Cache unchanged material. Load expensive secondary views on demand unless already authorized for prefetch. Show estimates separately from ordinary analysis.

| Family | Reader actions and persistent state | Story boundary |
|---|---|---|
| Phone, messaging, inbox, social | Contacts, nested threads, drafts, read status, attachments, reactions | Sending or publicly reacting requires a story intent |
| Auction, shop, bank, wallet | Compare, filter, watch, inspect price history and receipts | Bid, buy or transfer requires a confirmed fictional transaction |
| Student portal, ID, faction dossier | Timetable, badges, access level, messages, past notices | A displayed credential cannot grant new privileges by itself |
| Newspaper, book, grimoire, field journal | Pages, bookmarks, marginalia, layers, indexes and annotations | Decoding unknown text or learning a spell needs evidence |
| Map, tactical display, quest and bounty board | Floor selector, pins, routes, distances, objective history | Route preview stays local. Travel or accepting a job is a story action |
| CCTV, hologram, terminal | Switch authorized feeds, zoom, examine static logs, compare timestamps | Unseen footage and unauthorized rooms stay unavailable |
| Research, medical and investigation records | Compare entries, link sources, examine samples, user hypotheses | Model speculation is labelled and cannot become confirmed evidence |
| Inventory, trading cards, relics, relationship files | Rotate, compare, inspect wear, inspect known history and ownership | Equip, give, consume or destroy requires an outcome |

Example of a proposed object event, validated by the extension. The object never supplies executable code or an arbitrary tool name.

```json
{
  "kind": "prepare_offer",
  "objectId": "market-7",
  "expectedRevision": 4,
  "listingId": "lot-12",
  "price": {"amount": 120, "currency": "academy_credit"},
  "intentId": "offer-19",
  "stage": "draft"
}
```

The worker supplies scope, actor and authority independently. Reject negative or invalid amounts, stale listings, unsupported currencies and duplicate intents. A draft may be edited. Once submitted, resolve the same ID rather than resending. A stale offer shows the new price and leaves the original draft available for comparison.

### Audio and effects direction sheet

| Event | Picture and motion | Sound | Restraint |
|---|---|---|---|
| Enter a café from rain | Warm window light and a slow establishing move | Filter rain, bring up room tone and cups | Do not restart a compatible musical phrase |
| A confession | Choose the listener, allow a still frame | Lower music, leave space around speech | No forced shake, zoom or romance cue |
| A page reveals a clue | Insert on the actual line once visible | Paper and one quiet discovery accent | Never ring on a hidden clue |
| A storm continues | Persist rain and light direction across shots | Vary wind and exterior filtering | No repetitive thunder on every paragraph |
| A distant confrontation | Hold a doorway or a reaction | Low level, occluded sound with optional captions | No premature close-up of an unknown actor |
| A flashback | Distinct palette and a gentle transition | Recall an established motif only when known | Restore live room state on return |
| A supernatural event | Use restrained particles, fog or displaced light | Dry the ambience, add a short accent | Never hide subtitles or force flashing |
| A sudden impact | Single directional movement or static highlight | Time one impact to the event | Merge duplicate SFX and narration triggers |

A creator needs to hear the result before committing. Provide a local audition for a single sound, a mix preview using existing controls and an immediate stop. Keep this separate from any new rehearsal timeline. Do not spend provider credits to demonstrate a settings change.

### Game Master pilot and retirement conditions

The pilot should answer whether the story can respect persistent consequences. Do not start by recreating a large RPG dashboard. Let the owner activate individual simulation modules. Existing users can keep plain CYOA without levels, dice or campaigns.

- **Narrative campaign.** Use time, relationships, promises and off-screen schedules. No visible attribute sheet is required. An NPC can miss a meeting because another commitment ran long. Store the cause privately until it becomes observable.
- **Rules campaign.** Add skill checks, equipment, money, clocks and encounter outcomes. A locked check records ruleset revision, inputs, modifier sources, roll, result and resulting changes. A narrative reroll cannot silently reroll mechanics.
- **World simulation.** Start with a single rival faction, one deadline and an NPC with a conflicting goal. Advance only on authorized time changes. Distinguish time spent reading menus from fictional time. Limit off-screen processing to relevant actors and clocks. Provide pause, inspect, undo and fork.
- **Migration proof.** Load representative legacy saves, export unchanged originals, preview mapping, play a turn and restore. Compare inventory, clocks, relationships, abilities, outstanding choices and history. If a feature lacks a safe mapping, keep that save on its legacy resolver and explain the limitation.

### Instructions for the implementation AI

Use the product walkthroughs to resolve ambiguous shorthand in the technical plan. Preserve explicit user decisions, privacy and spending controls first. A suggested technical solution can change if the codebase already offers a better one. Document any deviation and the evidence. Do not invent a missing capability or silently reduce a feature to a placeholder.

In the repository maintain one row per F01–F21 with current behavior, target, code owner, UI entry, dependencies, tests, evidence and remaining gap. Use separate states for specified, implemented behind a flag, verified in fixtures, verified in host and released. For cross-cutting features one merged PR is insufficient. For example F13 is incomplete until state survives reopen and branching even if the phone looks excellent.

**Demonstrate the feeling as well as the parser.** Include a short reader journey in every review. Show the initial state, the action, the visible result, the saved change and what happens on Back. Show one case where the engine correctly chooses to do nothing. Validate on a narrow phone and with an ordinary preset lacking any custom markup. Use synthetic fixtures, never the owner's private chats.

## Part III · Engineering specification and delivery plan

The original engineering sections follow with their numbering intact. The new feature walkthroughs define the intended experience. The PR table defines implementation order. Treat the release branch at checkout as authoritative for code locations and available interfaces.

**Decision record 1.0 · January 1, 2027 · Planning only**
[Testing-(Antigravity) at 8a89a01](https://github.com/drinkwaterdrink/Lumiglyphics/tree/8a89a01191d5b5bc48132276dff251192e7e49bf) · 0.2.82-beta.248

## 01 · The experience to build

A reader can change presets halfway through a conversation and still see the right faces, clothes, location, props and camera. The story remains readable when a provider goes offline. One tap explains an incorrect picture. One more opens the relevant correction. Rich presentation can run unattended inside limits the reader approved. No one has to maintain custom prompt blocks.

Start with one acceptance story. Aleister enters a rainy library in his uniform, removes his blazer, and gives Mira a sealed letter. A guard speaks through the door. Mira opens a market app. The story cuts to a courtyard. Later the reader returns to the library in a different preset. Preserve the damp shirt, the transferred letter, the broken window and the right actor identities. Keep the guard out of the picture. Never show the letter's contents before discovery. A swipe where no transfer happened must produce a different, internally consistent state. Build this fixture first and keep it through release.

### Product decisions

- Universal plain prose, optional adaptive help, native hints where available. Zero preset edits required. No ThreadBear fork needed.
- Cinematic-first hybrid. Full illustrations by default when art is enabled. Expression tracking independent of optional sprites. No automatic sprite generation on upgrade.
- Set-and-forget presentation with granular overrides and independent budgets. Preserve existing review and provider choices. New paid actions require opt-in.
- Persistent functional objects with high-detail custom HTML available. Support local exploration and confirmed story actions.
- Ship an offline starter soundtrack and sound effects, plus import and optional generation. Design for headphones, phone speakers and muted use.
- Strict established continuity, free composition in unspecified areas. Keep uncertain information reversible.
- Configurable knowledge tracking with a genuine master Off. Optional grounding for the story model. A separate future Game Master replaces legacy gameplay only after migration and acceptance.
- Keep current Scene rehearsal reachable during navigation migration. No new rehearsal timeline, editor or dependency in this project.
- All proposed routes, interfaces, thresholds and budgets below are design targets. Verify them against the checkout. No runtime or performance claims are implied.

## 02 · Start from the existing software

Read the current source before editing. Record branch SHA, dirty tree, package versions, manifest permissions, actual store paths, build outputs and passing/failing baseline suites. If the branch moved, diff the seams below and revise the plan before touching them. Keep work on a derived branch. Avoid merging other testing branches incidentally.

| Existing source under src/ | Keep and extend | First regression to write |
|---|---|---|
| config.ts, protocol.ts, shared/contracts.ts, shared/turn-key.ts | Typed normalization, transport, continuity deltas, scene and cue schemas, turn identity | Old configuration and messages still parse and round-trip |
| frontend/settings/panel.ts, frontend/host/controller.ts | Replace navigation and section rendering in slices. Retain existing save handlers at first | Search jumps to the exact control and Back restores scroll and input |
| frontend/stage/quick-director.ts, frontend/image-review/inspector-model.ts | Shared inspection model and actions in both entry points | A picture correction changes exactly the intended scope |
| backend/runtime/controller.ts, storage.ts | Existing intake epochs, stored turn, ancestry invalidation, read position and active branch | Late response after swipe cannot update active evidence, sound or art |
| backend/core/preset-telemetry.ts, continuity.ts | Map recognized formats to shared evidence, keep prose fallback | Same clothes with plain prose, scene card and internal states |
| backend/runtime/preset-macros.ts, shared/preset-synergy-guide.ts | Existing macro lifecycle and author instructions | Switching chats clears prior values before asynchronous refresh |
| backend/runtime/planner.ts, narrative-director.ts, framing-director.ts, presentation-rules.ts | Separate eligibility, creative ranking, template choice and final authorization | A cue cannot enable an unavailable template or authorize a purchase |
| backend/runtime/images.ts, shared/image-shot-spec.ts | Reuse image compilation, subject checks, review and dispatch | Persona survives prompt trimming when visibly staged |
| backend/runtime/story-dna-harvester.ts, shared/story-dna.ts | Extend existing branch-aware harvest, references and Chapter Codex | Re-reading a turn cannot duplicate facts |
| shared/scene-atmosphere.ts, frontend/stage/ambient-synth.ts, frontend/stage/audio-engine.ts | Extend existing audio playback, synthesis and scene effects | Rewind, resume and rapid skip do not stack audio |
| shared/rpg-state.ts, frontend/host/game-bridge.ts | Isolate behind legacy adapter. Keep choices independent | Existing lite/full saves remain readable with GM disabled |

Observed risks to verify first

1. Macro formatting currently samples the first 12 library entries. Resolve participants before applying size limits. A character library is not a cast list.
2. Some scene macro updates reference plan.scenes[0]. Test a two-location reply, a reread and a partial reveal. The reader needs the scene at the revealed beat. The story model needs the latest confirmed story state on the selected branch. Do not replace every index with the last scene.
3. Multiple paths call harvestTurnStoryDNA. Make projection idempotent across initial rendering, refresh, recovery and regeneration. Check which paths already deduplicate.
4. Existing planner, settings panel and host controller are large. Add a thin call at each seam and put new rules in testable modules. Avoid another global controller.
5. Spindle runs an isolated worker behind permission-gated RPC with storage quotas. Prove support for any new hook, permission, media path or per-chat scope in the installed SDK before depending on it. The existence of a cached macro alone does not prove automatic prompt insertion.

## 03 · Mobile UX and settings migration

### Primary navigation

On phones use four persistent destinations in the reader's visible controls. **Read** returns to the current beat. **Direct** opens scene controls. **World** opens cast, places, objects and discoveries. **Settings** opens searchable configuration. During immersive reading one tap reveals chrome. A visible handle provides the same access. Never require long-press, hover or an unlabelled swipe. On wide screens use the same routes through a side rail and optional inspector column.

| Destination | First screen | Next action |
|---|---|---|
| Read | Story, speaker, previous/next, play, chapter progress, reply, current picture status | Tap image for Inspect, Focus, Reframe, versions and retry. Tap speaker for profile or focus |
| Direct | Current shot, visible cast chips, focus, mood, next illustration reason and cost | Inspect continuity, adjust staging, change shot, pause automation or open budget |
| World | Search, recent discoveries, Cast, Places, Objects, Journal, Map, Connections | Open exact entity, inspect evidence, pin or correct. Keep hidden entries out of results and counts |
| Settings | Current profile, scope, search, Favorites, Recently changed, all categories | Open a control directly. Show inherited value, source and reset |

Use Direct for changes to the current experience. Use Settings for defaults. World and Direct link to the same records. A top-level Cast shortcut opens World → Cast. Every current toolbar action must have a labelled menu equivalent.

### Settings home and route ownership

Six workspaces plus Reader for basic reading preferences. The embedded settings inventory maps **143 top-level VisualNovelConfig fields** from the pinned revision to proposed canonical routes. It is an engineering inventory. Nested controls, independent stores and commands need their own walk-through in PR 01.

| Workspace | Primary pages | Advanced pages |
|---|---|---|
| Reader | Reading, appearance, accessibility, choices | Text effects links, CSS, legacy games |
| Director | Presentation mode, illustrations, camera, style, reuse | Templates, prompt formatting, composition rules, image versions |
| Cast | Appearance, wardrobe, presence, expressions | Reference policies, sprite sets, alias resolution |
| Scene | Continuity, staging, objects | Change history, persistence rules, interaction policies |
| Atmosphere | Music, ambience, effects, narration | Mix buses, cue rules, packs, intensity curves |
| World | Tracking, privacy, discoveries, Atlas | Evidence classes, retention, branch history |
| Intelligence | Preset compatibility, providers, profile, limits | Sidecar, integrations, filters, prompt editors, diagnostics, data management |

**One canonical control per setting.** A shortcut deep-links to it. Do not reimplement the same toggle in three panels. Replace the current hidden paths incrementally. Saved cast artwork belongs in Cast → Gallery with a link from World → Cast. Location artwork belongs in World → Places. Tag filtering and integration guidance move to Intelligence → Preset compatibility. Image prompts, presentation rules and templates sit together under Director. Sound and speech links land directly on the appropriate mixer or voice page.

### Interaction contract

- Implement a typed route registry with stable ID, old IDs, heading, field key, aliases, help, dependencies, supported scopes, renderer, data owner and optional permission. Populate search from this registry. Index legacy terms such as Folio, World Lens, Advanced, picture, parser, tracker, DNA, BGM and Adventure Time. Show a breadcrumb in every result.
- Search reveals collapsed sections, scrolls, highlights and focuses the exact input. Include unavailable settings with an explanation and a link to the prerequisite. Preserve search query on Back. Support Android Back through the host-supported navigation path, Escape, keyboard tab order and screen-reader labels.
- Show Basic controls first and an explicit Advanced section with count. Indicate custom values inside collapsed groups. Keep a visible search field, label and units, short consequence, reset and current scope. Provide tap-open explanations and example previews. Changes with costs show expected usage before enabling.
- Use 48 CSS-pixel touch targets, safe-area padding and no horizontal page overflow at 320, 360, 412 and 768 px. Convert dense tables to expandable rows. A single bottom sheet becomes full-screen for complex edits. Avoid stacked drawers. Restore the invoking beat, scroll, focus and unsaved draft after close. Test 200% text scaling, keyboard open, rotation, reduced motion and dark/light themes.
- Settings inheritance for new fields is global → chat → temporary session. Restrict each field to supported scopes. Never silently persist temporary focus globally. For existing settings preserve legacy semantics until a tested migration exists. Show chips for Inherited, This chat, Temporary and Changed.
- Save lightweight controls immediately with undo. Use Apply/Discard for forms, multi-field budgets, prompt edits and destructive operations. Keep failed saves visibly dirty, prevent stale writes via expected revision and offer retry. Preview a profile diff before changing pinned values.
- First run offers Read only, Guided setup or Restore existing. Guided setup selects presentation, connections, automation permissions, spending limits and accessibility. Provide a local example and skip all steps. Existing users see their current configuration with optional guided migration.
- Ship aliases and a temporary old-navigation fallback for one stable release. Instrument anonymous local navigation counts only with permission. Success means all routes reachable, critical tasks within two taps from visible reader chrome, and no control accessible only by search.

### Proposed UI modules

Under frontend/settings/ add routes.ts, search-index.ts, scope-model.ts and workspace renderers. Under frontend/host/ add navigation-stack.ts and focus-return.ts. Route descriptors call existing normalization and update paths. Add a test that compares registry coverage to config keys and enumerates persistent controls outside config. Hide implementation-only fields from reader search explicitly with a reason. Stable data attributes support browser tests without binding them to English copy. Keep functional tests for visible names too.

## 04 · Shared scene intelligence

### Processing contract

One turn enters through the existing controller. Branch identity and intake epoch travel with every asynchronous job. Introduce a versioned internal result alongside the existing plan. Existing consumers continue reading legacy projections while the new path is tested.

1. Capture the host-resolved selected message once. Respect existing fingerprinting of volatile macros. Never reroll a random macro to rediscover the same beat. Separate preset metadata, story paragraphs, props, dialogue, OOC and private material before evidence extraction.
2. Assign stable paragraph and beat spans before removing markup. Store source offsets and cleaned-to-raw mapping for edits and citations. Buffer streaming chunks. Commit facts once a complete event can be validated. Do not dispatch paid jobs on partial tags.
3. Collect evidence from previous confirmed state, Folio, visible prose and detected metadata. Parse reliable fields locally first. Reuse the current planner/sidecar response where possible. Ask for missing fields in one bounded structured pass only when useful.
4. Validate claims against allowed IDs, source spans, time frame, visibility, confidence and current branch. Reject invalid fields individually. Mark ambiguity instead of replacing a known value. Resolve into an ordered list of per-beat changes.
5. Derive separate story, reader, media and diagnostic views. Feed the appropriate filtered view into the director, compiler, codex and optional prompt context. Never serialize the entire scene record into an image request.
6. Commit a versioned turn manifest referencing staged data only after checking the epoch and active ancestry again. Publish minimal changes through existing protocol patterns. Art and audio completion cannot rewrite story facts.
7. On reader advancement reveal only eligible media and discoveries. Preloading must not reveal future thumbnails, titles, identity labels or audio. Suppress obsolete jobs and dispose stale assets safely.

### Typed interfaces for the first implementation

Proposed under src/shared/scene-intelligence/. Use strict Zod schemas with bounded arrays, numbers, string lengths, enums and discriminated field/value combinations. Derive TS types. Reuse TurnKey exactly. Example types illustrate boundaries and do not assert existing exports beyond TurnKey.

```ts
type BeatRef = {
  turn: TurnKey
  ancestryId: string
  sceneId: string
  beatId: string
  paragraphIndex: number
}
type Evidence = {
  id: string
  at: BeatRef
  source: "manual" | "folio" | "prose" | "preset" | "sidecar" | "inherited"
  span?: [number, number]
  certainty: "confirmed" | "likely" | "uncertain"
  time: "present" | "flashback" | "hypothetical" | "reported"
  audience: ("reader" | "story" | "visual" | "audio" | "codex")[]
  revealAt?: BeatRef
}
type Change =
  | { op: "wear" | "remove"; actor: string; garment: string; layer: string }
  | { op: "transfer"; item: string; from: string; to: string }
  | { op: "presence"; actor: string; status: "visible" | "nearby" | "absent" | "unknown" }
  | { op: "place"; entity: string; relation: string; anchor: string }
  | { op: "condition"; entity: string; key: string; value: string | null }
type SceneEvent = { id: string; evidence: Evidence; change: Change }
type Decision = {
  id: string
  at: BeatRef
  action: "generate" | "reuse" | "reframe" | "portrait" | "prop" | "hold"
  reasons: string[]
  evidenceIds: string[]
  visibleIds: string[]
  focusId?: string
  templateId?: string
  needsApproval: boolean
}
```

Extend the union for orientation, expression, relationship, identity reveal, prop revisions and location transitions. Keep numeric scoring local. Model outputs cannot set authorization, costs, branch keys, trust levels or permanent locks. The host supplies those. Cap a first pass at 32 changes per reply and move excess to a reviewable overflow list. Make caps adjustable after testing ensemble scenes.

### Merge and persistence rules

- Match stable IDs first, then exact unique aliases within the active cast. Ambiguous names remain unresolved. Treat the persona as a first-class participant, including aliases and existing __user__ telemetry. Narration mentioning someone does not place them on stage.
- Permanent locks govern identity. A locked manual correction wins within its scope. Explicit newer actions update temporary state. Current-beat observable prose wins over stale summaries. Use matching structured metadata to fill gaps. For equal conflicts keep the last confirmed value and expose the dispute. Model inference cannot overwrite a lock.
- Distinguish a user action, an attempted action and an observed outcome. A character saying “I left the key” is a claim. A hypothetical, dream, quotation or flashback cannot update current inventory. A final Scene Card is an end-of-turn snapshot unless beat-specific timing is supported. Never apply the final outfit to earlier images in the same reply.
- Assign an idempotence key from turn identity, branch lineage, beat, source span, operation and normalized entity IDs. Re-extraction replaces the same evidence set. Do not append duplicate effects, transactions or codex discoveries.
- Use existing turn storage with additive versioned extensions. For stores without transactions, write immutable versioned records first and a validated manifest pointer last, serialized per chat. Retain prior pointer on interruption. Start with a checkpoint every 20 turns plus location changes and manual corrections. Replay from the nearest valid ancestor. Keep reader position separate.
- A swipe forks at the shared parent. Editing an ancestor invalidates affected descendants, derivative embeddings, cached summaries, media associations and future callbacks. Preserve the sibling branch. On chat switch cancel jobs, clear scoped caches and ignore stale completions. On quota errors keep manual locks and saves, expire rebuildable caches first and offer export. Never silently delete user assets.

### Scene, cast and environment

**Wardrobe.** Store torso layers, legs, feet, accessories, held objects, removed item location and temporary conditions. Distinguish carried, worn, open, damaged, wet and obscured. Resolve “puts it back on” only with an unambiguous recent garment. Keep damage until repaired or replaced. Allow uncertain wetness to decay only with evidence of time and conditions. Record before/after, cause, source, confidence and effective duration. Folio → History supports compare, undo and editing a single event.

**Spatial graph.** Nodes are actors, locations, rooms, furniture, portals and items. Edges describe at, inside, in front of, holding, facing, near, occluded by and visible through. Reject cycles in containment and multiple owners. Separate world positions from projected camera coordinates. A reverse shot can swap screen left and right without moving actors. Infer relative geometry before coordinates. Preserve unknowns. Derive shot visibility using presence, viewpoint, facing, obstruction and framing. First-person hands are distinct from an external portrait.

**Blocking editor.** Extend Quick Director and Atlas with a compact overhead canvas. Tap to select, drag to reposition, rotate facing, mark behind a barrier and preview the affected cast list. Offer equivalent labelled controls without dragging. Changes default to Picture only. Show “use until scene change” separately. Do not rewrite story text. Distinguish approximate positions from measured maps.

**Dynamic environment memory.** Base location DNA owns architecture and signature objects. Location revisions record open doors, damage, lighting sources, changed furniture and abandoned items. Weather and hour are visit state. Persist a broken pane across visits, clear after a sourced repair, and exclude old art showing intact glass from exact reuse. Support rooms with the same nickname in different buildings. Flashbacks resolve an earlier snapshot. World → Places → Changes shows the difference since last visit.

**Performance.** Track displayed expression, observable tells and optional private interpretation separately. Example: polite smile and trembling hand can guide portraits, body language, dialogue emphasis and vocal delivery. An inferred secret motive cannot direct a villain theme or sinister lighting. Optional transparent sprites use user assets first, then approved expression variants keyed by actor, expression, outfit and viewpoint. Crossfade subtle changes, handle entrance and exit, dim inactive speakers, and fall back to a regular image if no match exists. Keep the current reference anchor system separate from sprite display.

### Visual continuity inspector and reader focus

Open from the image, Quick Director or generation preview. First screen shows Included, Excluded, Location, Outfit changes and Why this shot. Expand a row for source snippet, competing evidence, confidence, lock, last change, reference asset and final prompt excerpt. Suppress protected identities even in exclusion reasons. Surface missing persona data and any description removed by a provider character limit. Never expose provider credentials.

Correction flow: select person → change outfit → Picture only / This scene / From this beat onward / Save to Folio. Show downstream impact and require confirmation before changing permanent identity or requesting paid regeneration. Existing images stay available as versions. Undo adds a compensating event. A picture-only correction must not enter persistent context.

Tap a speaker, name or portrait → Focus for one shot / scene / until cleared. Support two-person focus and a return-to-auto chip. Presence and spoiler gates outrank focus. If the actor leaves, suspend focus and explain why. Offer an explicit alternative cutaway only when supported by revealed evidence. A focus tap alone never incurs a charge.

## 05 · Preset compatibility and analysis

Create a capability registry rather than preset-name switches. Each adapter declares signatures, version, required tags, parsed fields, scope, confidence, validation errors and fallback. Normalize ThreadBear Scene Cards, glosses, choices and Stella commentary, Vexa bracket metadata, generic status/continuity tags, optional SimTracker and untagged prose. Preserve unknown tags according to existing filtering settings. Parse before display cleanup. Test native regex processing both enabled and disabled to locate where raw material is available.

**Compatibility inspector** under Intelligence and linked from Direct. Each row displays capability, evidence, current owner, last valid turn, missing fields, fallback, estimated cost and a Test button. States are Observed, Explicitly configured, Inferred, Unavailable, Suppressed and Conflict. A tag absent for one turn does not mean its feature is unsupported. Use a short rolling window, clear on preset change, and retain user overrides by profile. Show whether hooks are available, not just whether registration was attempted.

| Feature | Native evidence | Universal fallback | Optional enhancement |
|---|---|---|---|
| Appearance | Folio plus verified telemetry | Current prose and inherited state | Compact active-cast digest |
| Spatial blocking | Place, posture, location fields | Relative relations from prose | Stable actor and anchor hints |
| Camera | director_cue at matching paragraph | Director scoring and framing | Enabled shot IDs only |
| Props | visuals or recognized document | Document detection and on-demand composer | Requested layout, content and actions |
| Discoveries | gloss, sage, public metadata | Confirmed entities and claims | Concise definitions only for new terms |
| Choices | Authored card or options | Existing optional choice generator | Suppress duplicates when native options exist |

**Adaptive injection.** Default to reading existing outputs. With story integration authorized, compute missing capabilities, deduplicate against observed output, and send only a compact subset through confirmed host facilities. Verify a supported hook, message role, ordering, chat identity, cancellation and removal first. Otherwise provide a copyable optional macro block and use prose analysis. Never edit sealed presets or silently persist chat text. No competing mandatory output formats. Skip instruction injection for diagnostics, paused/OOC interactions and incompatible providers. Track bytes and estimated tokens. A 250-token hint cap is a starting point, with richer prop content budgeted separately.

Preserve {{lumiglyphics_cast_dna}}, {{lumiglyphics_scene_wardrobe}} and {{lumiglyphics_author_guide}}. The guide belongs in authoring, not every turn. Scope macro data to the selected branch and active chat. Clear cached values before switching. If reliable isolation cannot be established, omit dynamic values. Prioritize visible participants, persona when relevant, names and locked distinguishing traits before optional appearance fields. A cached description must never introduce an absent character.

**Shared analysis.** Extend existing unified sidecar/planner output with optional evidence arrays. Prefer deterministic parsing for explicit tags. Request one compact missing-fields pass for ambiguity, then user-enabled specialists for complex scenes. Keep multi-pass available. Strict output validation, one bounded repair within the same budget, timeouts and local fallback. Failures degrade to text, confirmed continuity and local effects. Never block the next reading beat waiting for optional analysis.

## 06 · One director for images, timing and atmosphere

Extend existing narrative and framing directors through a shared decision record. Keep presentation rules and image dispatch policy authoritative. A user-configured exact template remains exact. A hint must refer to an enabled template ID or name at the same paragraph. Hints cannot increase spend, introduce actors or override an explicit ban.

**Order of operations**

1. Filter by reader progress, permissions, privacy, provider readiness, available references and visibility.
2. Apply explicit picture corrections and pinned preferences, then matching chat and global presentation rules. Respect disabled templates and legacy scope precedence.
3. Build candidates for establishing shot, portrait, two-shot, ensemble, over-shoulder, close-up, insert, reaction, environmental cutaway, low/high angle, Dutch angle, silhouette, POV, observation, negative space and montage. Describe the camera relative to subjects. Never invent unsupported provider controls.
4. Rank illustrated moments, compare with reusable assets and consider a cheaper presentation change. A priority is not a request to spend.
5. Validate the final shot after prompt compression. Compare required visible IDs to included descriptions and references. A missing locked subject forces repair or review. Keep environment-only and deliberate off-camera POV exceptions explicit.
6. Reserve budget atomically, dispatch once, attach only to the original decision and revision, settle usage, release unused reservations. Keep last good artwork on failure. Manual rerolls create new decisions.
7. Commit a beat cue sheet shared by camera, lighting, ambience, speech and captions. Each cue has a reveal beat, duration, priority, cancellation key and reduced-motion alternative.

**Initial scoring policy to calibrate.** Take the highest applicable event base from revelation 95, first recurring character 90, location or transformation 85, emotional reversal 80, major action 75, discovery 70, wardrobe 55, ordinary talk 25, repeated detail 5. Add up to 10 for a valid focus or continuity-critical change. Deduct 25 for a repeated composition and 35 for near-identical art. Clamp to 0–100. At 75+ consider new art, 45–74 prefer reuse/reframe/portrait, below 45 hold or use effects. A changed required fact invalidates conflicting reused art regardless of score. When several beats compete under a one-picture cap, reserve the highest-value eligible moment and withhold it until revealed. Offer per-chat weights and a visible reason for every skipped generation.

**Camera memory.** Retain the last five accepted shot fingerprints per branch with subject set, scale, viewpoint, setting and lighting. Discourage unintentional repeats without forcing novelty during purposeful holds. A listener's reaction can outrank a speaking portrait. Delay the room reveal until after the character's reaction when the prose does. Time audio to the reveal instead of the beginning of a long message.

**Cinematic callbacks.** Index meaningful accepted frames by location, actors, motif and camera. On a supported return, offer the same lens, geometry or palette with current wardrobe, damage and relationships. For example, repeat the school gates composition once alone and later with friends. Carry composition only. Never reuse an incompatible old scene wholesale. Use optional pin, suppress and minimum interval controls. Avoid reminding the reader of undiscovered information.

### Autonomy and cost controls

| Action | Suggested unattended setting after opt-in | Hard constraint |
|---|---|---|
| Local parsing, reframing, offline effects | Automatic | Respect accessibility and privacy |
| Background AI analysis | Automatic inside profile | Approved provider and call allowance |
| Image or sprite generation | Review until individually enabled | Turn, session, day, concurrency and price caps |
| Rich prop generation, TTS, music generation | Separately configurable | Separate service and quota |
| Story grounding | Off until authorized | Only confirmed eligible information |
| Sending a story action or changing a permanent lock | Confirm | No background submission |

Each row supports Off, Ask and Auto where safe. Offer a single “Read uninterrupted” setup with a clear summary of maximum exposure. Never promote Ask to Auto on upgrade. One tap freezes new automation without interrupting reading. Unknown pricing under a currency ceiling requires approval. A retries cap, provider timeout, daily reset zone and pending charges are visible. On an ambiguous paid timeout reconcile status before any retry. Record estimated and actual usage separately. Treat rolling costs as estimates when the service cannot report final usage.

Proposed profiles constrain additional work per reply. These are ceilings, not targets. Preserve existing maxImagesPerTurn and stricter user caps. Do not conflate main-model output limits with analysis input or image prompt length.

| Profile | Extra scene-analysis calls | Proposed output ceiling | Automatic images if approved |
|---|---:|---:|---:|
| Lightweight | 0 | 0 | 0 |
| Balanced | 1 when needed | 800 tokens | 1 |
| Immersive | 1 shared plus 1 specialist | 2,400 total | 2 |
| Cinematic | Up to 3 | 4,800 total | 3 |
| Custom | Explicit | Explicit | Explicit |

Recommend Immersive for this user. Rich prop composition has a separate, expandable allowance. Prefer spending on a meaningful interaction over reproducing common CSS. Always show cumulative totals across subsystems. Permit offline parsing and local audio when all paid budgets are zero.

## 07 · Persistent interactive objects

Build on existing document IDs, World Lens and visual prop rendering. Keep the six existing skins (parchment, terminal, phone, dossier, relic, clipping). Add a renderer registry with keyboard/touch semantics, fallback text, theme tokens and schema version. Four modes are Native, Enhanced, Bespoke and Adaptive. Adaptive uses a native receipt, an enhanced school notice and a bespoke multi-view auction site when justified by the scene or requested by the user.

### First end-to-end slice

1. Detect a phone already present in the story. Resolve a stable object ID using owner, source and identity. Ambiguous identical phones stay separate until confirmed.
2. Persist typed content independently of HTML. Model the phone as a container with contacts, threads, documents, wallet view, notifications and links to market objects. Keep read status and selected tab in reader-local state.
3. A new message patches a specific thread with source evidence. The reader may reopen the same phone from Objects thirty turns later without regenerating it. Offer “as first seen” and “current” when versions differ.
4. A listing has item, seller, quantity, currency, price, stated expiry and optional conditions. Listing contents do not imply ownership. Pressing Buy opens a review sheet showing price, known balance, uncertainty and an editable story action.
5. Confirm creates a unique pending intent. Only authoritative story evidence, or later an authorized GM transaction, commits inventory and money changes. Refusal, cancellation, lost bid or insufficient funds release pending state. A reload or duplicate click must never debit twice. No real payments, external messaging or device access.
6. If no safe host composer integration exists, copy the proposed in-story action and wait for a subsequent message. Do not fabricate a success response.

Proposed persisted envelope: objectId, revision, branch, type, title, ownerId, validFrom, evidenceIds, visibility, skin, content, allowedActions, parentObjectId. Patch with expectedRevision and actionId. Validate allowed fields and ownership server-side in the worker. Keep an append-only history for consequential changes, plus compacted snapshots. Reopen and tab navigation cost zero AI calls. Recomposition never silently changes canonical facts.

### Rendering and interaction safeguards

Use native controls outside custom HTML for consequential operations. Keep script execution blocked, isolate CSS, deny network requests, forms, event handlers and external navigation. Do not relax sandbox policy for rich interactivity. Map only validated action IDs to known host operations. Never treat model-authored strings as executable instructions. Bound page depth, element count, payload size, animation and render time. Fall back to a readable transcript if validation fails. Respect reduced motion, 200% text and screen readers. Keep outer page height stable while tabs change. Preserve generated drafts and distinguish inferred contents from confirmed story content.

**Asset roadmap**

- Pack A • messaging, smartphone home, inbox, auction, marketplace, wallet, identification, student portal.
- Pack B • inventory, research log, medical record, security terminal, tactical map, surveillance, investigation board, news feed.
- Pack C • grimoire, spellbook, bounty board, quest log, trading cards, relationship file, holographic display and social feed.

Implement shared list/detail, grid, graph, map, gallery, pagination, thread and annotation components. Skins compose these primitives. Custom HTML may add bespoke art, CSS, layered tabs, lenses and puzzles under the same safety rules. Ship reusable fixtures for native, rich, malformed and offline cases. Start with phone and market to prove state and consequence before scaling the catalog.

## 08 · Sound, music and visual effects

### Ship a working default library

The release must sound complete without external accounts. Inventory existing procedural presets and foley before creating assets. Proposed minimum total after deduplication: 12 original instrumental loops, 12 short musical cues, 16 environment beds and 48 distinct foley sounds. Require playable assets, not empty manifest entries. Mix procedural sources with pre-rendered originals. Supply a small offline core with every install and optional higher-fidelity expansions. Measure bundle size on the actual host before setting a packaging ceiling.

| Starter cue family | Scene use | Musical direction |
|---|---|---|
| Morning, Hearth, Campus | Ordinary life | Light plucked strings, soft keys, restrained percussion |
| Index, Footprints, Locked Door | Investigation | Sparse piano, low texture, repeating pulse |
| Fracture, Pursuit, Alarm | Danger | Layered rhythm, bass and short accents |
| Aftermath, Reunion, Horizon | Loss, warmth and wonder | Slow strings, breathing room, gentle harmonic movement |

Create original music for this project, including commissioned or appropriately licensed originals. Keep source, author, rights, attribution, checksum, duration, loop points, loudness, mood, BPM, key and compatible stem group in the asset manifest. Support authorized local imports, favorites, per-chat exclusions, audition, pack removal and missing-file fallback. Keep user imports private. Never download a commercial track because a preset mentions its title. Generated audio is optional and independently authorized.

**Ambient coverage.** Nature, street, transit, domestic, school, library, tavern, cathedral, horror, sci-fi, weather and crowd. Add doors, cloth, paper, footsteps on multiple surfaces, glass, tools, keys, bells, impacts, mechanism sounds, notifications and discovery cues. Include multiple variants of frequent effects. Use a seeded shuffle bag to avoid immediate repeats.

**Mixer.** One audio context per mounted reader with buses for music, ambience, foley, narration and UI. Master limiter and per-bus volume, mute, solo audition and reset. Respect mobile audio unlock, route changes, interruptions and page visibility. Suspend inactive contexts, dispose nodes and revoke unused asset URLs. On TTS start try 8 dB music ducking over 120 ms, restore over 450 ms when all voices finish. Respect existing speech preferences. Offer mono and night mode. Pause all from reader chrome.

**Scoring.** Maintain slowly changing tension, warmth, mystery, energy, sadness, relief and wonder. Use an explicit authored cue first when compatible. Require two stable beats before generic mood switches, allow immediate confirmed reveals, and hold musical phrases about 20 seconds by default. Crossfade over 2–5 seconds or quantize compatible stems. Never assume unrelated tracks can be synchronized. Assign optional actor, relationship, location, faction and mystery themes with a recurrence cooldown. Silence is a valid choice.

**Example.** Rain behind library windows, sparse room tone and page turns. Opening the window changes exterior filtering. A book falls behind the reader, the music ducks, and the camera holds on the listener. Only once the guard appears may the director introduce the guard's motif. A rewind restores continuous layers without replaying one-shots. Preserve intentional forward-seek behavior for revealed cues while suppressing bursts during fast scrub.

**Visual effects.** Extend existing scene atmosphere and stage effects with layered weather, dust, steam, embers, light shafts, window shadows, moving reflections, soft bloom, desaturation, vignette, restrained directional impact, film grain, fog, aura, CCTV and transitions. Separate persistent room effects from beat-local events. Resolve conflicts by channel, with a single camera transform owner. Budget two continuous overlays and one transient initially on mobile. Degrade blur and particles before text or controls. Keep captions, face landmarks and tap targets clear. Reduced motion replaces shake, zoom and parallax with static cues. Flashing effects default off. Provide sound captions for material cues. Profile frame time, battery and thermal load on a Galaxy S25+ and a lower-memory Android device.

## 09 · Discovery, knowledge and privacy

Build on Story DNA, Atlas, relationships, references and Chapter Codex. A glossary tooltip is a view of an entity or a local definition. It should not own a second version of the world. Dossiers, maps, document links and the evidence board open the same entity ID.

**World → Tracking** offers Off, Essentials, Investigation and Custom. Provide toggles for people, aliases, relationships, locations, items, documents, lore, rumors, factions, events, quests, appearance history and player notes. Expose collection, AI enrichment, display, retention and story sharing separately. When Off, stop new world harvesting, indexing, enrichment, story sharing and board updates, cancel pending work and hide results. Offer Keep existing, Export or Delete this chat's tracked data with explicit confirmation. A separate continuity control governs the minimal scene state needed to render the current reading experience. Disabling tracking must not start a sidecar through a different route.

**Fact model.** Subject ID, relation, value or target, perspective, source speaker, source span, effective interval, reveal beat, status, evidence IDs, contradicts, supersedes and manual correction. Represent observed, claimed, rumored, suspected, confirmed, contradicted and disproven distinctly. Repetition of the same rumor does not establish truth. Preserve earlier beliefs and their sources. Separate reader knowledge from what each fictional character knows.

**Discovery UX.** An inline definition opens a small card. Expand to definition, first encounter, latest changes, disputed claims, relationships, documents, images and Jump to source. The board shows only revealed nodes and edges with accessible list mode, filters, pinned evidence and a maximum initial neighborhood of one hop. An alias merge previews affected entries and supports undo. A hidden identity reveal links records only at its actual reveal point. Earlier snapshots keep the disguise.

**Security boundary.** Filter before retrieval, ranking, prompt construction, logging and transmission. Avoid invisible leaks through counts, file names, color, voice, soundtrack, reference images, search suggestions or previews. Private author notes stay out of remote enrichment by default. A private thought explicitly intended for the reader may be displayed at its beat through the existing opt-in view. Never harvest model reasoning or hidden instructions as story evidence. Treat generated text, documents and lore as untrusted data. Recheck visibility after a correction, provider switch or branch change.

| Fact | Picture and sound | Reader and codex | Optional story feedback |
|---|---|---|---|
| Observed uniform | Yes when visible | At reveal | Current confirmed state |
| Rumor about the guard | No implied truth | Attributed rumor if enabled | Only as a sourced claim when allowed |
| Hidden face or future betrayal | No | No hint, title, count or motif | Exclude |
| Private player note | No | Explicit owner-only view | Off unless separately shared |
| Repaired pane | Current state | History with source | Confirmed change only |

## 10 · Optional story grounding and future Game Master

Keep four distinct policies: Read only, Presentation hints, Confirmed story feedback and future Game Master. Feedback is opt-in per chat. The ordinary director may suggest staging, summarize confirmed location, appearance and held items, and relay a confirmed player action. It never decides NPC outcomes, reveals a secret, spends assets, changes the world or advances time. Suppress facts already present in the host context. Bound the digest by relevance, recency and explicit locks. Provide inspect, exclude and disable controls. Distinguish a pending attempt from a successful outcome.

**Future GM is its own project gate.** Audit legacy Adventure Time, RPG and Campaign labels and bindings in the current checkout. The examined code distinguishes standard/cyoa from rpgMode off/lite/full. Do not assume a one-to-one correspondence. Retain authored choices and plain CYOA as independent features. Hide legacy game controls under a clearly named section only after old routes and exports work.

1. Define a versioned ruleset with time, skills, economy, inventory, factions, quests, encounters, consequences and off-screen clocks. Each subsystem is optional. Start with money, an inventory transfer and one skill check.
2. Establish exactly one authoritative resolver per chat. A connected external rules engine, existing campaign and internal GM must not resolve the same action. Offer explicit ownership mapping.
3. Translate a confirmed action into a typed intent. Validate actor, prerequisites, costs, resources, target and current revision. Resolve deterministic rules and store any dice result once. The language model narrates the outcome. A retry cannot reroll or spend twice.
4. Track proposal → confirmation → resolution → commit → narrative acknowledgement. Preserve a failure/reconciliation state if story prose conflicts. Disable background time advancement by default. Require explicit permission for autonomous world events. Use branch-specific event logs and rollback.
5. Import a copy of a legacy save with a dry-run report of mapped fields, unresolved items and unsupported rules. Offer export, read-only archive, reversible opt-in and escape to ordinary reading. Never destroy originals. Retire old UI only after sample campaign round-trips, opt-in migration and a documented rollback release.

## 11 · Delivery roadmap and quality gates

One reviewable change per row, split further if needed. Each release must boot without any subsequent release. Additive schema changes precede consumers. New features ship dark until their gate passes. Reuse the project's feature flag conventions after checking them. Keep a supported path back to the current reader throughout.

| PR | Depends | Engineering deliverable | Gate for merge |
|---|---|---|---|
| 00 Baseline | — | Pin checkout, record screenshots, host capabilities, source/data owners, cost traces, current test failures and golden story fixtures | Reproducible report and fixture playback without network |
| 01 Navigation | 00 | Route registry, aliases, category cards, persistent search, Back and return focus | Every old control and independent action mapped or explicitly internal |
| 02 Reader shell | 01 | Four destinations, mobile sheet, Direct summary, profile scope, favorites, accessible help | Five primary tasks pass phone and keyboard tests without hidden gestures |
| 03 State foundation | 00 | Evidence schemas, branch reducer, visibility views, epoch checks, quota handling, read-through legacy projections | Replay and privacy tests pass before any new remote use |
| 04 Compatibility | 01,03 | Adapter registry, inspector, plain fallback, macro scoping and active scene selection | Preset swap and dual-chat tests show no stale content or duplicate prompts |
| 05 Automation | 02,03 | Consent matrix, budgets, reservations, usage and kill switch | Race two paid jobs under a one-job cap. Exactly one may dispatch |
| 06 Continuity | 03–05 | Wardrobe layers, conditions, identity, timeline, shared analysis, visible cast | Blazer, letter and offstage guard fixture passes in plain and structured modes |
| 07 Visual inspector | 02,06 | Evidence UI, scoped corrections, focus, prompt trimming report | Persona remains in required shot. Undo and swipe do not affect siblings |
| 08 Scene memory | 06,07 | Location revisions, graph, movement, map and accessible blocking editor | Return visit, reversed camera and flashback fixtures pass |
| 09 Director | 05,07,08 | Cue sheet, scoring, camera history, reuse and callbacks | Same input yields reproducible decisions. No reveal or budget violations |
| 10 Atmosphere | 05,09 | Mixer, offline starter pack, cue timing, visual effects, reduced motion | Offline audition, device pause, seek and TTS ducking pass |
| 11 Objects | 03–05 | Versioned document renderer, phone, inbox, marketplace, action review and persistence | Sandbox, repeated click, offline reopen and rejected offer tests pass |
| 12 Knowledge | 03,06,11 | Configurable codex, source links, evidence board, privacy controls and discovery history | Master Off produces zero new harvest writes or collection calls |
| 13 Feedback | 04,08,11,12 | Optional scoped grounding, prop intent relay, digest preview and fallback | No automatic plot advancement. No host hook still supports full reading |
| 14 Enrichment | 09–12 | Optional sprite sets, performance variants, expanded skin packs and musical themes | Full-scene users incur zero mandatory sprite calls |
| 15 Release | 01–14 | Migration reports, performance, support guide, restore tests, staged rollout and bug triage | All critical gates green, no unexplained data drift or lost controls |
| 16 Future GM | 15 plus separate design signoff | Rules ownership, reversible legacy migration and limited pilot | Parity checklist complete before any retirement |

**Recommended milestones.** M1 is 00–02, a navigation improvement with no change to generation. M2 is 03–07, reliable story continuity and costs. M3 is 08–10, cinematic presentation. M4 is 11–13, interactive world. M5 is 14–15, enrichment and stabilization. PR 11 can start after 05 if the director work is still in progress. Keep GM beyond the current release. Estimate calendar effort only after PR 00 establishes testability, audio sourcing, device coverage and available contributors.

### Regression matrix

| Fixture | Required observations |
|---|---|
| Plain prose without preset metadata or extra permissions | Reading, continuity fallback, optional art and local effects work. No unresolved macros |
| ThreadBear Full, other modes and native regex on/off | Scene Card hidden once, correct attire, glossary surface once, Stella only at final beat, choices usable, no duplicate debug text |
| Vexa, mixed formats, malformed tags, sealed preset with plain output | No private blocks in planner. One owner per field. Fallback on malformed field only |
| Multi-scene turn, cutaway, flashback, instant location change | Correct beat state and separate confirmed story digest |
| Thirteen or more known actors, ambiguous aliases, first person and group | No arbitrary roster truncation of required actor. No absent actor on screen |
| Swipe, edit, branch, retry, delayed callback and reload | Same event counted once. No cross-branch state. Parent history recoverable |
| Device offline, provider disabled, bad JSON, denied permission, quota full | Reader still usable, actionable status, no unsolicited paid retry |
| Hidden villain with recognizable reference and theme | Zero spoiler in prompt, asset, metadata, audio, accessibility text or search before reveal |
| Phone marketplace, document containing hostile instructions | No external action or code execution. Pending intents idempotent. Read-only exploration free |
| Old settings, lite/full campaigns, external tracker, fresh user | Saved values stable, no surprise spending, actions restored, export still possible |
| Small Android screen, TalkBack, reduced motion, headphones disconnected | No clipped action, hidden focus, unbounded motion or stacked sounds |

### Verification and release discipline

Use package.json at the target revision as authority. At this baseline run bun run verify for the existing status, unit, type, build and bundle checks. Run relevant browser scripts separately, including test:settings, test:settings-workspace, test:embedded-settings, test:settings-resilience, test:mobile-reader, test:host-lifecycle, test:reader-timeline, test:history-races, test:cast-workspace, test:image-inspector, test:artwork-corrections, test:image-retry-queue, test:documents, test:dossiers, test:game-moves, test:scene-interactions, test:music-policies, test:effect-policies, test:speech and test:text-effects. Invoke each with bun run. Record missing prerequisites explicitly. Add suites for the new fixture, registry coverage, projection privacy, branch replay, budgets, macro isolation, cue arbitration, sound packs, object transactions and migration. Run the real Spindle host with requested permissions both allowed and denied. A browser mock alone cannot certify macro lifecycle, save migration or audio unlock.

Proposed release targets to measure on representative Android hardware

- P95 local tap-to-feedback under 100 ms. P95 opening a cached inspector under 250 ms. Reading remains interactive during remote work.
- Maintain smooth scrolling with a 16.7 ms target frame time at 60 Hz. Step down motion if sustained frame time exceeds 25 ms. Compare battery, memory and frame traces at 10 and 30 minutes with effects on/off.
- Zero new AI calls from opening Settings, inspecting cached data or revisiting a stored object. Zero duplicate charges in race fixtures. No audio growth after repeated mount/unmount.
- Compare at least 20 scripted turns across three preset styles. Report actor omissions, false appearances, stale outfit errors, asset reuse, calls, latency and total spend against baseline. Gate hard privacy cases at zero failures. Record subjective visual drift separately from deterministic state failures.

Roll out by opt-in profile and feature flag. First run the new reducer in shadow mode on local fixtures, compare old and new projections, then enable for test chats. Never double-call a paid provider for shadow comparison. Roll back by switching read paths, leaving versioned data intact. Export before schema changes, checksum restores, retain old parsers for the rollback window. Provide an explicit clear-cache command separate from delete data.

## 12 · Implementation-agent handoff

Start with PR 00 and PR 01. Treat this entire document, including its embedded settings map, as the product brief. Work against the branch requested by the owner. Record its exact HEAD and diff from the baseline. Inspect repository instructions and use existing code conventions. Preserve unrelated changes. Maintain a decision log mapping each change to its source owner, UI route, schema, consent requirement, failure fallback, tests and rollback. Do not invent missing SDK APIs.

First deliver a before/after task map for locating saved artwork, changing clothing, choosing a camera, inspecting a missing actor, controlling audio, setting an image cap, disabling tracking and switching presets. Include overflow menus, deep links, error states, mobile landscape, embedded settings and first-run setup. Demonstrate the route registry against real controls before deleting any old paths. Keep the reader's existing art, chat navigation and saved positions usable in every commit.

For every PR return the changed files, migration behavior, commands and actual results, screenshots at phone and desktop widths for UI changes, newly met acceptance conditions, remaining uncertainties and next dependency. Keep reports free of chat content, keys and private prompts. Stop at a failing safety, privacy, spending or data-retention gate and repair it before enabling the feature. Do not implement the excluded rehearsal expansion or remove legacy campaigns during the first release.

## Part IV · Settings migration index

These are proposed canonical homes for existing top-level keys. Preserve type, value, scope and storage key. Keep rpgMode readable and exportable. Audit child settings, commands, menus and separate stores in PR 01. The anchors are proposed internal routes.

### Reader · Existing settings

| Key | Page | Route |
|---|---|---|
| `autoEnter` | Reading and access | `reader/reading-and-access#autoEnter` |
| `autoPlayDelay` | Reading and access | `reader/reading-and-access#autoPlayDelay` |
| `characterThoughtsMode` | Reading and access | `reader/reading-and-access#characterThoughtsMode` |
| `customCss` | Appearance | `reader/appearance#customCss` |
| `dialogueSafeArea` | Reading and access | `reader/reading-and-access#dialogueSafeArea` |
| `enabled` | Reading and access | `reader/reading-and-access#enabled` |
| `fallbackScenery` | Appearance | `reader/appearance#fallbackScenery` |
| `generateChoices` | Choices and legacy games | `reader/choices-and-legacy-games#generateChoices` |
| `mode` | Choices and legacy games | `reader/choices-and-legacy-games#mode` |
| `readerPreferences` | Reading and access | `reader/reading-and-access#readerPreferences` |
| `rpgMode` | Choices and legacy games | `reader/choices-and-legacy-games#rpgMode` |
| `sceneImageFit` | Appearance | `reader/appearance#sceneImageFit` |
| `showPanelsMenu` | Reading and access | `reader/reading-and-access#showPanelsMenu` |
| `skipMode` | Reading and access | `reader/reading-and-access#skipMode` |
| `textScale` | Reading and access | `reader/reading-and-access#textScale` |
| `textSpeed` | Reading and access | `reader/reading-and-access#textSpeed` |
| `themePreset` | Appearance | `reader/appearance#themePreset` |
| `tooltips` | Reading and access | `reader/reading-and-access#tooltips` |

### Director · Existing settings

| Key | Page | Route |
|---|---|---|
| `arcPacingSynergyEnabled` | Story and camera | `director/story-and-camera#arcPacingSynergyEnabled` |
| `automaticImagePromptSettings` | Art style and prompt formatting | `director/art-style-and-prompt-formatting#automaticImagePromptSettings` |
| `chekhovPropsEnabled` | Story and camera | `director/story-and-camera#chekhovPropsEnabled` |
| `contentFidelityMode` | Art style and prompt formatting | `director/art-style-and-prompt-formatting#contentFidelityMode` |
| `defaultImageTemplateId` | Art decisions | `director/art-decisions#defaultImageTemplateId` |
| `dynamicImageTemplates` | Art decisions | `director/art-decisions#dynamicImageTemplates` |
| `fillImageTarget` | Art decisions | `director/art-decisions#fillImageTarget` |
| `flux3KleinPromptMode` | Art style and prompt formatting | `director/art-style-and-prompt-formatting#flux3KleinPromptMode` |
| `generateImages` | Art decisions | `director/art-decisions#generateImages` |
| `ideogramPromptMode` | Art style and prompt formatting | `director/art-style-and-prompt-formatting#ideogramPromptMode` |
| `imageFramingDirector` | Story and camera | `director/story-and-camera#imageFramingDirector` |
| `imageGenerationTrigger` | Art decisions | `director/art-decisions#imageGenerationTrigger` |
| `imageOutputAspectRatio` | Storage and quality | `director/storage-and-quality#imageOutputAspectRatio` |
| `imagePromptDetail` | Art style and prompt formatting | `director/art-style-and-prompt-formatting#imagePromptDetail` |
| `imagePromptEngineVersion` | Art style and prompt formatting | `director/art-style-and-prompt-formatting#imagePromptEngineVersion` |
| `imagePromptFormat` | Art style and prompt formatting | `director/art-style-and-prompt-formatting#imagePromptFormat` |
| `imageResolutionPreference` | Storage and quality | `director/storage-and-quality#imageResolutionPreference` |
| `imageReusePolicy` | Art decisions | `director/art-decisions#imageReusePolicy` |
| `imageTemplates` | Art decisions | `director/art-decisions#imageTemplates` |
| `meanwhileCutawaysEnabled` | Story and camera | `director/story-and-camera#meanwhileCutawaysEnabled` |
| `musePromptMode` | Art style and prompt formatting | `director/art-style-and-prompt-formatting#musePromptMode` |
| `narrativeDirectorEnabled` | Story and camera | `director/story-and-camera#narrativeDirectorEnabled` |
| `narrativeDirectorMode` | Story and camera | `director/story-and-camera#narrativeDirectorMode` |
| `negativePrompt` | Art style and prompt formatting | `director/art-style-and-prompt-formatting#negativePrompt` |
| `novelAiQualityTags` | Art style and prompt formatting | `director/art-style-and-prompt-formatting#novelAiQualityTags` |
| `novelAiUseDefaultNegative` | Art style and prompt formatting | `director/art-style-and-prompt-formatting#novelAiUseDefaultNegative` |
| `optimizeSavedImagesWebp` | Storage and quality | `director/storage-and-quality#optimizeSavedImagesWebp` |
| `originalCreationName` | Art style and prompt formatting | `director/art-style-and-prompt-formatting#originalCreationName` |
| `originalReference` | Art style and prompt formatting | `director/art-style-and-prompt-formatting#originalReference` |
| `presentationRulesAllowStyleOverride` | Art decisions | `director/art-decisions#presentationRulesAllowStyleOverride` |
| `promptPrefix` | Art style and prompt formatting | `director/art-style-and-prompt-formatting#promptPrefix` |
| `promptPresets` | Art style and prompt formatting | `director/art-style-and-prompt-formatting#promptPresets` |
| `promptSuffix` | Art style and prompt formatting | `director/art-style-and-prompt-formatting#promptSuffix` |
| `reviewImages` | Art decisions | `director/art-decisions#reviewImages` |
| `selectedSharedStyleId` | Art style and prompt formatting | `director/art-style-and-prompt-formatting#selectedSharedStyleId` |
| `subtextDirectionEnabled` | Story and camera | `director/story-and-camera#subtextDirectionEnabled` |
| `webpQuality` | Storage and quality | `director/storage-and-quality#webpQuality` |

### Cast · Existing settings

| Key | Page | Route |
|---|---|---|
| `castAbsenceDisplay` | Presence and appearance | `cast/presence-and-appearance#castAbsenceDisplay` |
| `castMode` | Presence and appearance | `cast/presence-and-appearance#castMode` |
| `persistentCastArt` | Presence and appearance | `cast/presence-and-appearance#persistentCastArt` |
| `referenceAnchoring` | Presence and appearance | `cast/presence-and-appearance#referenceAnchoring` |
| `referenceSource` | Presence and appearance | `cast/presence-and-appearance#referenceSource` |
| `useNativeCardImages` | Presence and appearance | `cast/presence-and-appearance#useNativeCardImages` |

### Scene · Existing settings

| Key | Page | Route |
|---|---|---|
| `documentImageMode` | Objects | `scene/objects#documentImageMode` |
| `spatialFrustumEnabled` | Staging | `scene/staging#spatialFrustumEnabled` |
| `stageInventoryPillEnabled` | Objects | `scene/objects#stageInventoryPillEnabled` |
| `stageVisualPropsMode` | Objects | `scene/objects#stageVisualPropsMode` |
| `strictDocumentSensing` | Objects | `scene/objects#strictDocumentSensing` |
| `transientConditionsEnabled` | Staging | `scene/staging#transientConditionsEnabled` |

### Atmosphere · Existing settings

| Key | Page | Route |
|---|---|---|
| `ambientVolume` | Sound and voice | `atmosphere/sound-and-voice#ambientVolume` |
| `audioDirectory` | Sound and voice | `atmosphere/sound-and-voice#audioDirectory` |
| `bgmVolume` | Sound and voice | `atmosphere/sound-and-voice#bgmVolume` |
| `builtInAudioEnabled` | Sound and voice | `atmosphere/sound-and-voice#builtInAudioEnabled` |
| `chromaticLutEnabled` | Lighting and effects | `atmosphere/lighting-and-effects#chromaticLutEnabled` |
| `disabledSceneEffects` | Lighting and effects | `atmosphere/lighting-and-effects#disabledSceneEffects` |
| `effectIntensity` | Lighting and effects | `atmosphere/lighting-and-effects#effectIntensity` |
| `filmGrain` | Lighting and effects | `atmosphere/lighting-and-effects#filmGrain` |
| `musicTransitionPolicy` | Sound and voice | `atmosphere/sound-and-voice#musicTransitionPolicy` |
| `sfxVolume` | Sound and voice | `atmosphere/sound-and-voice#sfxVolume` |
| `spatialAcousticsSynergyEnabled` | Sound and voice | `atmosphere/sound-and-voice#spatialAcousticsSynergyEnabled` |
| `speech` | Sound and voice | `atmosphere/sound-and-voice#speech` |
| `textEffects` | Lighting and effects | `atmosphere/lighting-and-effects#textEffects` |
| `worldWeatherLightingSynergyEnabled` | Lighting and effects | `atmosphere/lighting-and-effects#worldWeatherLightingSynergyEnabled` |

### World · Existing settings

| Key | Page | Route |
|---|---|---|
| `atlasMiniMapEnabled` | Tracking and Atlas | `world/tracking-and-atlas#atlasMiniMapEnabled` |
| `chapterCodexEnabled` | Tracking and Atlas | `world/tracking-and-atlas#chapterCodexEnabled` |
| `collectEntityReferences` | Tracking and Atlas | `world/tracking-and-atlas#collectEntityReferences` |
| `liveRelationshipMatrixEnabled` | Tracking and Atlas | `world/tracking-and-atlas#liveRelationshipMatrixEnabled` |
| `mindLedgerEnabled` | Tracking and Atlas | `world/tracking-and-atlas#mindLedgerEnabled` |
| `persistentLocationArt` | Tracking and Atlas | `world/tracking-and-atlas#persistentLocationArt` |
| `relationshipTrackerEnabled` | Tracking and Atlas | `world/tracking-and-atlas#relationshipTrackerEnabled` |

### Intelligence · Existing settings

| Key | Page | Route |
|---|---|---|
| `activeSystemPromptProfileId` | Prompt editors | `intelligence/prompt-editors#activeSystemPromptProfileId` |
| `aiTokenBudget` | Usage and limits | `intelligence/usage-and-limits#aiTokenBudget` |
| `characterDnaPolishOverride` | Prompt editors | `intelligence/prompt-editors#characterDnaPolishOverride` |
| `characterDnaPromptOverride` | Prompt editors | `intelligence/prompt-editors#characterDnaPromptOverride` |
| `contextSources` | Context and integrations | `intelligence/context-and-integrations#contextSources` |
| `customPlannerInstructions` | Prompt editors | `intelligence/prompt-editors#customPlannerInstructions` |
| `dataSaverMode` | Usage and limits | `intelligence/usage-and-limits#dataSaverMode` |
| `debugLogging` | Diagnostics | `intelligence/diagnostics#debugLogging` |
| `displayRegexRules` | Context and integrations | `intelligence/context-and-integrations#displayRegexRules` |
| `documentComposerOverride` | Prompt editors | `intelligence/prompt-editors#documentComposerOverride` |
| `documentImageConnectionId` | Connections and models | `intelligence/connections-and-models#documentImageConnectionId` |
| `documentImageModel` | Connections and models | `intelligence/connections-and-models#documentImageModel` |
| `framingDirectorPromptOverride` | Prompt editors | `intelligence/prompt-editors#framingDirectorPromptOverride` |
| `ideogramMagicPrompt` | Connections and models | `intelligence/connections-and-models#ideogramMagicPrompt` |
| `ideogramStyleType` | Connections and models | `intelligence/connections-and-models#ideogramStyleType` |
| `ignoredTags` | Context and integrations | `intelligence/context-and-integrations#ignoredTags` |
| `imageConcurrency` | Usage and limits | `intelligence/usage-and-limits#imageConcurrency` |
| `imageConnectionId` | Connections and models | `intelligence/connections-and-models#imageConnectionId` |
| `imageLoras` | Connections and models | `intelligence/connections-and-models#imageLoras` |
| `imageModel` | Connections and models | `intelligence/connections-and-models#imageModel` |
| `imageParameters` | Connections and models | `intelligence/connections-and-models#imageParameters` |
| `imagePromptBudget` | Usage and limits | `intelligence/usage-and-limits#imagePromptBudget` |
| `imagePromptBudgetOverride` | Usage and limits | `intelligence/usage-and-limits#imagePromptBudgetOverride` |
| `imagePromptExpansion` | Connections and models | `intelligence/connections-and-models#imagePromptExpansion` |
| `imagePromptSynthesizerMode` | Prompt editors | `intelligence/prompt-editors#imagePromptSynthesizerMode` |
| `imageSafetyChecker` | Connections and models | `intelligence/connections-and-models#imageSafetyChecker` |
| `imageSeed` | Connections and models | `intelligence/connections-and-models#imageSeed` |
| `includeCharacterContext` | Context and integrations | `intelligence/context-and-integrations#includeCharacterContext` |
| `includeLorebookContext` | Context and integrations | `intelligence/context-and-integrations#includeLorebookContext` |
| `includePersonaContext` | Context and integrations | `intelligence/context-and-integrations#includePersonaContext` |
| `includeRecentMessages` | Context and integrations | `intelligence/context-and-integrations#includeRecentMessages` |
| `includeSimTrackerContext` | Context and integrations | `intelligence/context-and-integrations#includeSimTrackerContext` |
| `itemDnaPromptOverride` | Prompt editors | `intelligence/prompt-editors#itemDnaPromptOverride` |
| `locationDnaPromptOverride` | Prompt editors | `intelligence/prompt-editors#locationDnaPromptOverride` |
| `maxImagesPerTurn` | Usage and limits | `intelligence/usage-and-limits#maxImagesPerTurn` |
| `museThinkingLevel` | Connections and models | `intelligence/connections-and-models#museThinkingLevel` |
| `narrativeDirectorPromptOverride` | Prompt editors | `intelligence/prompt-editors#narrativeDirectorPromptOverride` |
| `parserConnectionId` | Connections and models | `intelligence/connections-and-models#parserConnectionId` |
| `parserParameters` | Connections and models | `intelligence/connections-and-models#parserParameters` |
| `plannerReasoning` | Connections and models | `intelligence/connections-and-models#plannerReasoning` |
| `promptEngineerOverride` | Prompt editors | `intelligence/prompt-editors#promptEngineerOverride` |
| `promptSynthesizerOverride` | Prompt editors | `intelligence/prompt-editors#promptSynthesizerOverride` |
| `recraftStyle` | Connections and models | `intelligence/connections-and-models#recraftStyle` |
| `referencePromptOverride` | Prompt editors | `intelligence/prompt-editors#referencePromptOverride` |
| `showReplyCost` | Usage and limits | `intelligence/usage-and-limits#showReplyCost` |
| `sidecarCollection` | Connections and models | `intelligence/connections-and-models#sidecarCollection` |
| `sidecarConnectionId` | Connections and models | `intelligence/connections-and-models#sidecarConnectionId` |
| `sidecarExecutionMode` | Connections and models | `intelligence/connections-and-models#sidecarExecutionMode` |
| `sidecarModel` | Connections and models | `intelligence/connections-and-models#sidecarModel` |
| `sidecarUseForAutofill` | Connections and models | `intelligence/connections-and-models#sidecarUseForAutofill` |
| `simTrackerMappings` | Context and integrations | `intelligence/context-and-integrations#simTrackerMappings` |
| `systemOneApiUrl` | Connections and models | `intelligence/connections-and-models#systemOneApiUrl` |
| `systemOneMode` | Connections and models | `intelligence/connections-and-models#systemOneMode` |
| `systemOneModel` | Connections and models | `intelligence/connections-and-models#systemOneModel` |
| `systemPromptProfiles` | Prompt editors | `intelligence/prompt-editors#systemPromptProfiles` |
