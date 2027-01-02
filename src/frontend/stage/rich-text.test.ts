import assert from "node:assert/strict";
import test from "node:test";
import { clampDialogueColorForContrast, formatDialogueText, parseCustomRegexRules } from "./rich-text.js";
import { TEXT_EFFECT_IDS } from "../../shared/text-effects.js";

test("parses custom regex rules with flags", () => {
  const input = `/§([^§]+)§/g => <em class="vn-transmission">$1</em>\n/foo/i => bar`;
  const rules = parseCustomRegexRules(input);
  assert.equal(rules.length, 2);
  assert.equal(rules[0]!.replacement, '<em class="vn-transmission">$1</em>');
});

test('invalid literal flags do not compile a fallback pattern',()=>{
  assert.equal(parseCustomRegexRules('/foo/gg => bar').length,0);
});

test("renders markdown bold and italic safely", () => {
  const result = formatDialogueText("Hello **bold** and *italic* world!");
  assert.match(result, /<strong>bold<\/strong>/);
  assert.match(result, /<em>italic<\/em>/);
});

test("renders <font color> tags safely", () => {
  const input = '<font color="#D98AE8">"Too late. Word is in jungle now."</font>';
  const result = formatDialogueText(input);
  assert.match(result, /<font color="#D98AE8">/);
  assert.match(result, /Too late/);
});

test("applies regex transformation for transmission keys like §Krrk—§", () => {
  const rules = parseCustomRegexRules('/§([^§]+)§/g => <em class="vn-transmission">$1</em>');
  const result = formatDialogueText("§Krrk—§ Did you hear that?", rules);
  assert.match(result, /<em class="vn-transmission">Krrk—<\/em>/);
});

test("strips inline card img tags completely from formatted text", () => {
  const result = formatDialogueText('Hello <img="neeko_excited"> there!');
  assert.equal(result, "Hello  there!");
});

test("escapes unsafe HTML script tags", () => {
  const result = formatDialogueText('<script>alert("xss")</script>');
  assert.doesNotMatch(result, /<script>/);
  assert.match(result, /&lt;script&gt;/);
});

test("renders complex nested markdown and underscore formatting", () => {
  assert.equal(
    formatDialogueText("**bold and *italic* inside**"),
    "<strong>bold and <em>italic</em> inside</strong>"
  );
  assert.equal(
    formatDialogueText("*italic and **bold** inside*"),
    "<em>italic and <strong>bold</strong> inside</em>"
  );
  assert.equal(
    formatDialogueText("***triple asterisk***"),
    "<strong><em>triple asterisk</em></strong>"
  );
  assert.equal(
    formatDialogueText("___triple underscore___"),
    "<strong><em>triple underscore</em></strong>"
  );
  assert.equal(
    formatDialogueText("This is _italic_ and __bold__ with underscores."),
    "This is <em>italic</em> and <strong>bold</strong> with underscores."
  );
  assert.equal(
    formatDialogueText("variable_name_with_underscores"),
    "variable_name_with_underscores"
  );
  assert.equal(
    formatDialogueText("`inline code` and ~~strikethrough~~"),
    "<code>inline code</code> and <del>strikethrough</del>"
  );
});

test("renders font tags with multiple attributes and preserves quotes", () => {
  const input = '<font color="#4a7c59" style="font-weight:bold">"Taking the bait?"</font> you murmur. <font color="#e05275" style="letter-spacing:0.03em">"Maybe I am."</font>';
  const result = formatDialogueText(input);
  assert.match(result, /<font color="#4a7c59" style="font-weight:bold">"Taking the bait\?"<\/font>/);
  assert.match(result, /<font color="#e05275" style="letter-spacing:0.03em">"Maybe I am\."<\/font>/);
});

test("renders font tags wrapping markdown italic", () => {
  const input = '<font color="#e05275">*Look at you trying to sound so collected,*</font>';
  const result = formatDialogueText(input);
  assert.equal(result, '<font color="#e05275"><em>Look at you trying to sound so collected,</em></font>');
});

test("strips dangerous attributes like onmouseover from font or span", () => {
  const input = '<font onmouseover="alert(1)" color="red">danger</font>';
  const result = formatDialogueText(input);
  assert.doesNotMatch(result, /onmouseover/);
  assert.match(result, /<font color="red">danger<\/font>/);
});

test("strips markdown formatting when stripMarkdown is requested", () => {
  const input = "*I stretch, a languid motion.* **Time**: Wednesday\nHello **world**!";
  const result = formatDialogueText(input, [], { stripMarkdown: true });
  assert.equal(result, "I stretch, a languid motion. Hello world!");
});

test("forces dialogue quotes on spoken dialogue lines when forceQuotes is requested", () => {
  const input = "W-What kind?!";
  const result = formatDialogueText(input, [], { forceQuotes: true, hasSpeaker: true });
  assert.equal(result, '"W-What kind?!"');
});

test("preserves existing quotes when forceQuotes is requested", () => {
  const input = '"Already quoted!"';
  const result = formatDialogueText(input, [], { forceQuotes: true, hasSpeaker: true });
  assert.equal(result, '"Already quoted!"');
});


// ---- Inline text effects ------------------------------------------------

test("text effect tags become effect spans, case-insensitive", () => {
  assert.equal(formatDialogueText("<shake>No!</shake>"), '<span data-vn-text-fx="shake">No!</span>');
  assert.equal(formatDialogueText("<RAINBOW>magic</Rainbow>"), '<span data-vn-text-fx="rainbow">magic</span>');
  assert.equal(formatDialogueText("< wave >la</ wave >"), '<span data-vn-text-fx="wave">la</span>');
});

test("every catalogue id is recognised", () => {
  for (const id of TEXT_EFFECT_IDS) {
    assert.equal(formatDialogueText(`<${id}>x</${id}>`), `<span data-vn-text-fx="${id}">x</span>`);
  }
});

test("text effects nest", () => {
  assert.equal(
    formatDialogueText("<rainbow><wave>la la</wave></rainbow>"),
    '<span data-vn-text-fx="rainbow"><span data-vn-text-fx="wave">la la</span></span>',
  );
});

test("unclosed effect tags are dropped and never swallow the paragraph", () => {
  assert.equal(formatDialogueText("<shake>No! and **then** more"), "No! and <strong>then</strong> more");
  // An inner tag left open is dropped; the outer pair still works.
  assert.equal(formatDialogueText("<rainbow><wave>la</rainbow> after"), '<span data-vn-text-fx="rainbow">la</span> after');
  // Stray closing tags disappear too.
  assert.equal(formatDialogueText("plain</shake> text"), "plain text");
  // Later markup keeps working.
  assert.equal(formatDialogueText("<glow>a <em>b</em> c"), "a <em>b</em> c");
});

test("crossed effect tags stay balanced", () => {
  const result = formatDialogueText("<shake>a<wave>b</shake>c</wave>");
  assert.equal(result, '<span data-vn-text-fx="shake">ab</span>c');
});

test("markdown inside effects keeps working", () => {
  assert.equal(
    formatDialogueText("<shout>**STOP** *now*</shout>"),
    '<span data-vn-text-fx="shout"><strong>STOP</strong> <em>now</em></span>',
  );
});

test("effect tags in inline code stay literal", () => {
  assert.equal(formatDialogueText("Type `<shake>x</shake>` to shake."), "Type <code>&lt;shake&gt;x&lt;/shake&gt;</code> to shake.");
});

test("unknown tags and effect tags with attributes stay escaped text", () => {
  assert.equal(formatDialogueText("<sparkle>hi</sparkle>"), "&lt;sparkle&gt;hi&lt;/sparkle&gt;");
  const xss = formatDialogueText('<shake onmouseover="alert(1)">x</shake>');
  assert.doesNotMatch(xss, /<span[^>]*onmouseover/);
  assert.doesNotMatch(xss, /<shake/);
  assert.match(xss, /&lt;shake onmouseover/);
});

test("effect content stays escaped", () => {
  const result = formatDialogueText('<wave><script>alert(1)</script></wave>');
  assert.equal(result, '<span data-vn-text-fx="wave">&lt;script&gt;alert(1)&lt;/script&gt;</span>');
});

test("the span attribute form accepts catalogue ids only", () => {
  assert.equal(
    formatDialogueText('<span data-vn-text-fx="Wave">la</span>'),
    '<span data-vn-text-fx="wave">la</span>',
  );
  assert.equal(formatDialogueText('<span data-vn-text-fx="x&quot; onclick=alert(1)">la</span>'), "<span>la</span>");
  assert.equal(formatDialogueText("<span data-vn-text-fx='nope' class=\"a\">la</span>"), '<span>la</span>');
});

test("display regex rules can emit effect tags", () => {
  const rules = parseCustomRegexRules("/\\b(magic)\\b/gi => <rainbow>$1</rainbow>");
  assert.equal(
    formatDialogueText("Real Magic here.", rules),
    'Real <span data-vn-text-fx="rainbow">Magic</span> here.',
  );
});

test("effects survive the markdown-stripping presets and forced quotes", () => {
  const result = formatDialogueText("<shake>**No!**</shake>", [], { stripMarkdown: true, forceQuotes: true, hasSpeaker: true });
  assert.equal(result, '"<span data-vn-text-fx="shake">No!</span>"');
});

test("story CSS rejects fetching properties, CSS syntax tricks and indirect values", () => {
  const attacks = [
    String.raw`background-image:u\72l(https://audit.invalid/pixel)`,
    'background-image:u/**/rl(https://audit.invalid/pixel)',
    'background-image:image-set("https://audit.invalid/pixel" 1x)',
    String.raw`b\61ckground:red`,
    '--image:url(https://audit.invalid/pixel);background:var(--image)',
    'color:var(--remote);font-family:AuditRemote',
    'font:16px AuditRemote;list-style:inside url(https://audit.invalid/pixel)',
    'color:red!important;position:fixed;inset:0',
    'color:&#114;ed',
    'color:red/*comment*/',
    'color:rgb(1);background-color:hsl(12, 20, 30)',
  ];
  for (const style of attacks) {
    assert.equal(formatDialogueText(`<span style="${style.replace(/"/g, "'")}">x</span>`), '<span>x</span>', style);
  }
});

test("story CSS preserves only validated text formatting declarations", () => {
  assert.equal(
    formatDialogueText('<span style="color:#D98AE8; background-color:rgb(10, 20, 30); font-weight:bold; font-style:italic; letter-spacing:0.03em; text-decoration:underline; position:fixed">safe</span>'),
    '<span style="color:#D98AE8;background-color:rgb(10, 20, 30);font-weight:bold;font-style:italic;letter-spacing:0.03em;text-decoration:underline">safe</span>',
  );
  assert.equal(formatDialogueText('<ruby>漢<rt>kan</rt><rp>(</rp></ruby> **bold** <wave>effect</wave>'), '<ruby>漢<rt>kan</rt><rp>(</rp></ruby> <strong>bold</strong> <span data-vn-text-fx="wave">effect</span>');
  assert.equal(formatDialogueText('<span style="color:rgba(12, 34, 56, 0.5);background-color:hsl(120 50% 50% / 25%)">x</span>'), '<span style="color:rgba(12, 34, 56, 0.5);background-color:hsl(120 50% 50% / 25%)">x</span>');
});

test("story classes and font attributes cannot select fetching rules or custom fonts", () => {
  assert.equal(formatDialogueText('<em class="remote vn-transmission other">radio</em>'), '<em class="vn-transmission">radio</em>');
  assert.equal(formatDialogueText('<font face="AuditRemote" color="red" size="7">x</font>'), '<font color="red" size="7">x</font>');
  assert.equal(formatDialogueText('<font face="monospace" color="urlx" size="900">x</font>'), '<font face="monospace">x</font>');
  assert.equal(formatDialogueText('(Motti)The stocky recruit swallows. "Yessir."<sage:whisper>"Yessir."</sage>'), '(Motti)The stocky recruit swallows. <span data-vn-text-fx="whisper">"Yessir."</span>');
});

test("normalizes Braille blanks, wide Unicode spaces, and double horizontal spaces without breaking image marker stripping", () => {
  assert.equal(
    formatDialogueText("The\u2800shout\u2800hits\u2003you\u00A0\u00A0before  you   clear the threshold."),
    "The shout hits you before you clear the threshold.",
  );
  assert.equal(
    formatDialogueText("\u2801\u2803 preserved braille\u2800pattern"),
    "\u2801\u2803 preserved braille\u2800pattern",
  );
});

test("clamps speaker dialogue colors for dark and light VN dialogue surfaces", () => {
  const lifted = clampDialogueColorForContrast("#1E3A8A", "dark");
  assert.notEqual(lifted.toLowerCase(), "#1e3a8a");
  assert.match(lifted, /^#[0-9a-f]{6}$/);
  const darkened = clampDialogueColorForContrast("#FEF08A", "light");
  assert.notEqual(darkened.toLowerCase(), "#fef08a");
  assert.match(darkened, /^#[0-9a-f]{6}$/);
  const formatted = formatDialogueText('<span style="color:#1E3A8A">"Low navy."</span>', [], { surfaceTone: "dark" });
  assert.ok(!formatted.toLowerCase().includes("#1e3a8a"));
  assert.ok(formatted.includes('style="color:#'));
});
