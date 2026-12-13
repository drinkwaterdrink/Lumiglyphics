import assert from "node:assert/strict";
import test from "node:test";
import { parseTrackerYaml } from "./tracker-yaml.js";

test("parses block mappings, nested objects, and indented or zero-indented sequences", () => {
  const doc = parseTrackerYaml(`---
# Header comment
characters:
- name: Mira
  appearance:
    hair: silver
    eyes: green
  aliases: [Silver, Captain]
  present: true
  affection: 42
  trust: -3
worldData:
  location: "Observatory: North Wing"
  time: 10:30 PM
...`);

  assert.deepEqual(doc, {
    characters: [
      {
        name: "Mira",
        appearance: { hair: "silver", eyes: "green" },
        aliases: ["Silver", "Captain"],
        present: true,
        affection: 42,
        trust: -3,
      },
    ],
    worldData: {
      location: "Observatory: North Wing",
      time: "10:30 PM",
    },
  });
});

test("preserves ampersands in plain prose, hex colors, quoted escapes, and multiline block scalars", () => {
  const doc = parseTrackerYaml(`
title: Salt & pepper
accent: "#ff00aa" # inline comment
note: 'It''s fine: really'
literal: |
  Line one
  Line two
folded: >
  First part
  second part
`);

  assert.equal(doc.title, "Salt & pepper");
  assert.equal(doc.accent, "#ff00aa");
  assert.equal(doc.note, "It's fine: really");
  assert.equal(doc.literal, "Line one\nLine two\n");
  assert.equal(doc.folded, "First part second part\n");
});

test("parses flow objects and nested flow arrays", () => {
  const doc = parseTrackerYaml(`
meta: { active: true, tags: ["one", 'two', 3], empty: null }
`);
  assert.deepEqual(doc.meta, {
    active: true,
    tags: ["one", "two", 3],
    empty: null,
  });
});

test("rejects duplicate keys, anchors/aliases, tab indentation, and unclosed quotes or brackets", () => {
  const invalidCases = [
    "characters: []\ncharacters: []",
    "meta: { a: 1, a: 2 }",
    "a: &a [x, x]\ncharacters: [*a, *a]",
    "characters:\n\t- name: Mira",
    'characters:\n  - name: "unclosed',
    "characters: [a, b",
    "- topLevelArray",
  ];
  for (const raw of invalidCases) {
    assert.throws(() => parseTrackerYaml(raw), /Malformed tracker YAML/);
  }
});
