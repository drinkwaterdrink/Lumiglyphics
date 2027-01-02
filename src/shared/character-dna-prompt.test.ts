import { describe, expect, test } from "bun:test";
import { createEmptyCharacterDNA, formatCharacterDNAForImagePrompt, mergeCharacterDNA } from "./character-dna.js";
import { handleCharacterDnaRequest } from "../backend/runtime/character-dna-workflow.js";
import { loadCharacterDNALibrary } from "../backend/runtime/character-dna-store.js";

describe("Character DNA appearance prompt compiler & AI polish lock", () => {
  test("anchors rich hair, eye, and build phrases to their nouns (Valentina Vasconcelos case)", () => {
    const valentina = mergeCharacterDNA(createEmptyCharacterDNA("Valentina Vasconcelos", "valentina"), {
      build: {
        age: "Mid forties",
        gender: "woman",
        height: "medium-height, poised carriage with balanced proportions",
        bodyType: "slender, softly curved figure with an upright, well-groomed posture",
        skinTone: "warm sun-touched olive complexion",
      },
      faceFeatures: "high cheekbones, straight nose, full mouth, elegant oval face",
      hair: {
        color: "deep espresso brown",
        length: "long, falling past the shoulder blades",
        style: "glossy loose waves with a side part, tucked back on one side",
      },
      eyes: {
        color: "gold-flecked amber",
        shape: "almond-shaped, level-lidded and appraising",
      },
      distinguishingFeatures: ["beauty mark beneath the left eye"],
      activeOutfit: "Burgundy-and-cream wrap dress over silk lounge trousers and soft house slippers",
      demeanor: "composed and coolly gracious, with a measuring, self-assured gaze",
    });

    const prompt = formatCharacterDNAForImagePrompt(valentina);

    // Core identity ("woman") leads cleanly without being buried behind multi-clause height/body modifiers
    expect(prompt.startsWith("Mid forties woman with warm sun-touched olive complexion,")).toBe(true);
    // Hair noun anchors BEFORE long length/style clauses so it never reads like "elegant oval face, long, falling past the shoulder blades"
    expect(prompt).toContain(
      "elegant oval face, deep espresso brown hair, long, falling past the shoulder blades, glossy loose waves with a side part, tucked back on one side"
    );
    // Eyes noun anchors BEFORE rich shape modifiers
    expect(prompt).toContain("gold-flecked amber eyes, almond-shaped, level-lidded and appraising");
    // Dynamic outfit and demeanor remain intact
    expect(prompt).toContain("wearing Burgundy-and-cream wrap dress over silk lounge trousers and soft house slippers");
  });

  test("preserves compact natural modifier order for simple short traits", () => {
    const simple = mergeCharacterDNA(createEmptyCharacterDNA("Sayori", "sayori"), {
      build: { age: "young adult", gender: "woman", height: "tall", bodyType: "slender", skinTone: "fair" },
      hair: { color: "coral pink", length: "short", style: "messy" },
      eyes: { color: "sky blue", shape: "bright" },
    });

    const prompt = formatCharacterDNAForImagePrompt(simple);
    expect(prompt).toContain("young adult tall slender woman with fair skin");
    expect(prompt).toContain("short messy coral pink hair");
    expect(prompt).toContain("bright sky blue eyes");
  });

  test("locked compiledPrompt overrides auto-compiled body/hair/face while keeping dynamic outfit and conditions", () => {
    const locked = mergeCharacterDNA(createEmptyCharacterDNA("Valentina", "valentina"), {
      build: { age: "Mid forties", gender: "woman" },
      hair: { color: "brown", length: "long" },
      compiledPrompt: "poised mid-forties woman with warm olive skin, deep espresso brown hair in glossy loose waves past her shoulders, and gold-flecked amber eyes",
      lockCompiledPrompt: true,
      activeOutfit: "crimson evening gown",
      transientConditions: ["rain-dampened shoulders"],
    });

    const prompt = formatCharacterDNAForImagePrompt(locked);
    expect(prompt).toBe(
      "poised mid-forties woman with warm olive skin, deep espresso brown hair in glossy loose waves past her shoulders, and gold-flecked amber eyes, wearing crimson evening gown, rain-dampened shoulders"
    );
  });

  test("compile_prompt workflow action synthesizes physical traits via LLM without mutating saved DNA", async () => {
    const storage = new Map<string, unknown>();
    const sent: Array<{ message: any; userId: string }> = [];
    let rawCalls = 0;
    const spindle: any = {
      userStorage: {
        getJson: async (p: string, o?: { fallback?: unknown }) => structuredClone(storage.get(p) ?? o?.fallback ?? null),
        setJson: async (p: string, v: unknown) => { storage.set(p, structuredClone(v)); },
      },
      chat: { getMessages: async () => [] },
      connections: { list: async () => [{ id: "conn-1", name: "Test", provider: "openai", model: "gpt-4o-mini", is_default: true }] },
      generate: {
        raw: async () => {
          rawCalls += 1;
          return { content: '"poised mid-forties woman with warm olive skin, deep espresso brown hair falling past her shoulders in glossy loose waves, and gold-flecked amber eyes"' };
        },
      },
      sendToFrontend: (message: any, userId: string) => { sent.push({ message, userId }); },
    };

    const dna = mergeCharacterDNA(createEmptyCharacterDNA("Valentina", "valentina"), {
      build: { age: "Mid forties", gender: "woman" },
      hair: { color: "deep espresso brown", length: "long, falling past the shoulder blades" },
      activeOutfit: "silk dress",
    });

    await handleCharacterDnaRequest(
      spindle,
      { type: "vn_character_dna", action: "compile_prompt", chatId: "chat-1", requestId: "req-1", dna },
      "user-1"
    );

    expect(rawCalls).toBe(1);
    const reply = sent.at(-1)?.message;
    expect(reply?.compiledForId).toBe("valentina");
    expect(reply?.compiledPrompt).toBe(
      "poised mid-forties woman with warm olive skin, deep espresso brown hair falling past her shoulders in glossy loose waves, and gold-flecked amber eyes"
    );
    // Stored library remains unmutated until the user clicks Save
    const lib = await loadCharacterDNALibrary(spindle, "chat-1", "user-1");
    expect(Object.keys(lib.characters)).toHaveLength(0);
  });
});
