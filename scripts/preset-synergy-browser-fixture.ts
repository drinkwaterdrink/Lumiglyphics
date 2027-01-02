import { VnStage } from "../src/frontend/stage/vn-stage.js";
import { prepareNarrative } from "../src/backend/core/paragraphs.js";

const SAMPLE_DEM_REPLY = `<prose>
<fate odds="75" roll="20">
<pass>Your thumb presses cleanly under the black wax seal before it snaps.</pass>
<fail>The wax splinters noisily across the stone sill.</fail>
</fate>

<visuals preset="parchment" title="Returner Estate Notice">
<h4>Returner Estate Notice</h4>
<p>To <strong>Aleister Crowley</strong>: Present the V-03 brass-and-obsidian disc at <strong>Vault #03, Trade Row</strong>.</p>
</visuals>

<true_thoughts character="Valentina Vasconcelos" color="#CC79A7">Beyond Lake Mobius. Nineteen sixty-nine again. God help me.</true_thoughts>

<span style="color:#1E3A8A">"<whispering>Keep your voice down</whispering>, Aleister. Lake Mobius is no campus rumor."</span>
</prose>

<sage>
- [World] Lake Mobius | The Known Edge | Humanity inhabits continents set within Lake Mobius; beyond its far shore lies the uncharted Dark Continent.
</sage>`;

const mount = document.createElement("div");
Object.assign(mount.style, {
  position: "fixed",
  inset: "0",
  background: "#08090d",
});
document.body.append(mount);

const prepared = prepareNarrative(SAMPLE_DEM_REPLY);
const stage = new VnStage({
  mount,
  textSpeed: 0,
  onSubmit: () => {},
  onChoice: () => {},
});

stage.setThemePreset("lumiverse");
stage.setStageVisualPropsMode("auto_open");
stage.setCharacterThoughtsMode("peek");
stage.loadTurn({
  mode: "standard",
  paragraphs: prepared.paragraphs.map((p) => ({
    id: `p-${p.index}`,
    text: p.text,
    speaker: "Valentina Vasconcelos",
  })),
  choices: [],
  initialParagraphIndex: 0,
});
stage.setTurnPanels(prepared.panels, "chat-qa:msg-1:0:fp-qa-0001");
stage.setPresetMechanics({
  thoughtPeeks: prepared.thoughtPeeks,
  sageInsights: prepared.sageInsights,
  fateOutcomes: prepared.fateOutcomes,
});

Object.assign(window, { stage, prepared });
