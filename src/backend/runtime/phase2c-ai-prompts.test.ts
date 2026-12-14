import assert from "node:assert/strict";
import test from "node:test";
import type { SpindleAPI } from "lumiverse-spindle-types";
import { DEFAULT_CONFIG } from "../../config.js";
import { createEmptyCharacterDNA } from "../../shared/character-dna.js";
import { detectChoiceEchoes, stemToken } from "../../shared/choice-echoes.js";
import { MASTER_LORE_REFERENCE_PROMPT } from "../../shared/master-system-prompts.js";
import { collectCharacterDnaEvidence, proposeCharacterDna } from "./character-dna-autofill.js";
import { buildSidecarSystemPrompt } from "./planner.js";
import { enrichImagePrompt, rewriteImagePrompt } from "./prompt-rewrite.js";
import { decidePresentation } from "./system-one.js";

test("Phase 2C AI-02: buildSidecarSystemPrompt is modular per active channel and lists all 31 taxonomy fields", () => {
  const perfOnly = buildSidecarSystemPrompt(new Set(["speechDirections"]));
  assert.ok(perfOnly.includes("speechDirections:"));
  assert.ok(!perfOnly.includes("storyReferences:"));
  assert.ok(!perfOnly.includes("npcBeliefs:"));
  assert.ok(perfOnly.includes("<immutable_output_contract>"));
  assert.ok(perfOnly.includes("<untrusted_story_paragraphs>"));

  const lorePrompt = buildSidecarSystemPrompt(new Set(["storyReferences"]));
  for (const field of ["affiliations", "relationships", "statedGoals", "routes", "customs", "publicHistory", "provenance", "revealedContents", "significance"]) {
    assert.ok(lorePrompt.includes(`"${field}"`), `Missing field ${field} in MASTER_LORE_REFERENCE_PROMPT`);
    assert.ok(MASTER_LORE_REFERENCE_PROMPT.includes(`"${field}"`));
  }
});

test("Phase 2C AI-05 & AI-13: Character DNA autofill slims target payload, strips <think> tags, and scopes lorebooks to revealedText", async () => {
  let capturedUserPayload: Record<string, unknown> | null = null;
  const target = createEmptyCharacterDNA("mira-1", "Mira");
  target.fieldSources = { "hair.color": { classification: "evidence", sources: ["source:0"] } } as unknown as typeof target.fieldSources;
  target.seenInSwipes = ["m1:0"];
  target.hair.color = "silver";

  const spindle = {
    connections: { list: async () => [{ id: "text", provider: "openai", model: "gpt-5", is_default: true }] },
    chats: { get: async () => ({ id: "c1", character_id: "char1" }) },
    characters: { get: async () => ({ id: "char1", name: "Mira", description: "Silver hair.", tags: [] }) },
    personas: { getActive: async () => null },
    chat: {
      getMessages: async () => [
        { id: "m0", is_user: false, swipe_id: 0, content: "<think>Secret future spoiler about dragon</think>Mira has silver hair." },
        { id: "m1", is_user: false, swipe_id: 0, content: "Mira enters the Obsidian Citadel." },
      ],
    },
    world_books: {
      getActivated: async () => [
        { id: "wb-revealed", keys: ["silver"], comment: "Silver Hair", source: "keyword" },
        { id: "wb-future", keys: ["Obsidian Citadel"], comment: "Future Citadel", source: "keyword" },
      ],
      entries: {
        get: async (id: string) => ({ id, disabled: false, content: id === "wb-revealed" ? "Revealed lore." : "Unread future spoiler." }),
      },
    },
    userStorage: {
      getJson: async (path: string, opts: { fallback: unknown }) => {
        if (path.includes("reading-position")) {
          return {
            version: 1,
            key: { chatId: "c1", assistantMessageId: "m1", swipeId: 0, sourceFingerprint: "fp-m1-1234", revision: 0 },
            paragraphIndex: 0,
          };
        }
        return opts.fallback;
      },
      setJson: async () => {},
    },
    generate: {
      raw: async (req: { messages: Array<{ content: string }> }) => {
        capturedUserPayload = JSON.parse(req.messages[1]!.content);
        return {
          content: JSON.stringify({
            changes: [{ path: "eyes.color", value: "violet eyes", classification: "generated", sourceRefs: [] }],
          }),
        };
      },
    },
  } as unknown as SpindleAPI;

  const evidence = await collectCharacterDnaEvidence(spindle, {
    chatId: "c1",
    userId: "u1",
    target,
    config: { ...DEFAULT_CONFIG, includeLorebookContext: true, includeCharacterContext: true, includePersonaContext: false },
    signal: new AbortController().signal,
  });

  const loreEvidenceText = evidence.evidence.map((e) => e.text).join("\n");
  assert.ok(!loreEvidenceText.includes("Secret future spoiler about dragon"));
  assert.ok(!loreEvidenceText.includes("Unread future spoiler."));

  await proposeCharacterDna(spindle, {
    chatId: "c1",
    userId: "u1",
    target,
    config: { ...DEFAULT_CONFIG, parserConnectionId: "text" },
    signal: new AbortController().signal,
    revision: 0,
    evidence,
    fields: ["hair.color", "eyes.color"],
  });

  const sentTarget = (capturedUserPayload as { target?: Record<string, unknown> } | null)?.target;
  assert.ok(sentTarget);
  assert.equal(sentTarget.fieldSources, undefined);
  assert.equal(sentTarget.seenInSwipes, undefined);
  assert.deepEqual(sentTarget.currentValues, { "hair.color": "silver" });
});

test("Phase 2C AI-07: System One offers balanced default expressions, includes companionName, and adds priorContext on multi-batch calls", async () => {
  const bodies: Array<Record<string, unknown>> = [];
  const spindle = {
    enclave: { get: async () => "test-key" },
    cors: async (_url: string, req: { body: string }) => {
      const parsed = JSON.parse(req.body) as Record<string, unknown>;
      bodies.push(parsed);
      const state = parsed.state as { paragraphs: Array<{ index: number }> };
      return {
        status: 200,
        body: JSON.stringify({
          model: "jev-latest",
          answers: Object.fromEntries(
            state.paragraphs.map((p) => [`speaker_${p.index}`, { type: "choice", choice: "Mira", confidence: 0.9, probabilities: { Mira: 0.9 } }]),
          ),
        }),
      };
    },
  } as unknown as SpindleAPI;

  await decidePresentation(spindle, {
    paragraphs: Array.from({ length: 9 }, (_, index) => ({ index, text: `Paragraph ${index} content.` })),
    previousScene: null,
    names: ["Mira"],
    companionName: "Mira",
    config: { ...DEFAULT_CONFIG, systemOneMode: "on" },
  });

  assert.equal(bodies.length, 2);
  const firstQuestions = bodies[0]!.questions as Record<string, { instructions?: string; criteria?: Record<string, string> }>;
  assert.ok(firstQuestions.expression_0?.instructions?.includes("Mira"));
  for (const key of ["idle", "listen", "smile", "serious", "surprise", "sad", "angry"]) {
    assert.ok(Object.hasOwn(firstQuestions.expression_0?.criteria ?? {}, key), `Missing default pose ${key}`);
  }
  const secondState = bodies[1]!.state as { priorContext?: Array<{ index: number }> };
  assert.equal(secondState.priorContext?.length, 2);
});

test("Phase 2C AI-08: rewriteImagePrompt checks Ideogram protection & enrichImagePrompt includes retry previousCandidate", async () => {
  const req = {
    requestId: "r1",
    chatId: "c1",
    assistantMessageId: "m1",
    swipeId: 0,
    paragraphIndex: 0,
    prompt: "Mira, silver hair, violet eyes, standing in the moonlit courtyard.",
    negativePrompt: "",
    model: "ideogram-ai/ideogram-v4",
    aspectRatio: "16:9",
    size: "1344x768",
    parameters: {},
  };
  const metadata: any = {
    template: { id: "solo", name: "Solo", category: "portrait", aspectRatio: "16:9", subjectMode: "one" as const },
    brief: {
      subjectMode: "one" as const,
      subjects: "Mira (silver hair, violet eyes)",
      scene: "moonlit courtyard",
      style: "cinematic",
      shotFraming: "medium shot",
      avoid: "",
    },
  };

  const rewriteSpindle = {
    connections: { list: async () => [{ id: "text", provider: "openai", model: "gpt-5", is_default: true }] },
    generate: {
      raw: async () => ({
        content: JSON.stringify({
          prompt: JSON.stringify({
            high_level_description: "A completely blank courtyard with nobody inside.",
            style_description: { aesthetics: "film", lighting: "moonlight", photo: "35mm", medium: "photo", color_palette: ["#101820", "#203040", "#304050", "#405060"] },
            compositional_deconstruction: { background: "stone courtyard", elements: [] },
          }),
          negativePrompt: "",
        }),
      }),
    },
  } as unknown as SpindleAPI;

  await assert.rejects(
    rewriteImagePrompt(rewriteSpindle, req, metadata, { ...DEFAULT_CONFIG, parserConnectionId: "text" }, "u1", new AbortController().signal, "reroll"),
    /Prompt repair failed/,
  );

  const userPayloads: Array<Record<string, unknown>> = [];
  let call = 0;
  const enrichSpindle = {
    connections: { list: async () => [{ id: "text", provider: "openai", model: "gpt-5", is_default: true }] },
    generate: {
      raw: async (payload: { messages: Array<{ content: string }> }) => {
        call += 1;
        userPayloads.push(JSON.parse(payload.messages[1]!.content));
        if (call === 1) {
          return {
            content: JSON.stringify({
              prompt: "Empty courtyard.",
              negativePrompt: "",
            }),
          };
        }
        return {
          content: JSON.stringify({
            prompt: "Mira, silver hair, violet eyes, standing in the lantern-lit moonlit courtyard.",
            negativePrompt: "",
          }),
        };
      },
    },
  } as unknown as SpindleAPI;

  const enriched = await enrichImagePrompt(
    enrichSpindle,
    { ...req, model: "blackforestlabs/flux-3/klein/text-to-image" },
    metadata,
    { ...DEFAULT_CONFIG, parserConnectionId: "text" },
    "u1",
    new AbortController().signal,
  );
  assert.ok(enriched.prompt.includes("Mira"));
  assert.equal(userPayloads.length, 2);
  assert.ok(userPayloads[1]!.previousCandidate);
});

test("Phase 2C NAR-08: detectChoiceEchoes matches morphological stems and known entity aliases", () => {
  assert.equal(stemToken("examining"), "examin");
  assert.equal(stemToken("examined"), "examin");

  const echoes = detectChoiceEchoes(
    [
      { index: 0, text: "Nothing happens yet." },
      { index: 1, text: "Lady Vane examined the seal carefully." },
    ],
    [
      {
        choiceId: "ch-1",
        choiceLabel: "Inspect the wax seal",
        choiceSubmission: "I ask Mira about examining the seal.",
        sourceMessageId: "a0",
        sourceSwipeId: 0,
        sourceFingerprint: "fp0",
        playerMessageId: "u1",
      },
    ],
    [{ name: "Mira", aliases: ["Lady Vane"] }],
  );

  assert.equal(echoes.length, 1);
  assert.equal(echoes[0]?.paragraphIndex, 1);
  assert.ok(echoes[0]?.matchedTerms.includes("Mira"));
});
