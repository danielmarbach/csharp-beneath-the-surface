---
name: C# Beneath the Surface
description: Slide template for a code-heavy performance talk, built for dark rooms and the last row.
colors:
  navy: "#16283b"
  card: "#0f1d2c"
  card-bar: "#1b3047"
  line: "#2b4a6a"
  signature-blue: "#3c6d9d"
  blue-light: "#8fb8e0"
  line-tint: "#22405f"
  row-tint: "#373a3e"
  attention-orange: "#ffa94d"
  text: "#e8eef4"
  muted: "#9fb6cc"
  faint: "#7f98b2"
  on-brand: "#ffffff"
  on-brand-muted: "#c5d6e8"
  syntax-keyword: "#8ab4ff"
  syntax-type: "#4fd6c3"
  syntax-string: "#a8dc7a"
  syntax-number: "#d9a2ff"
  syntax-comment: "#98aec4"
typography:
  display:
    fontFamily: "Bricolage Grotesque Variable, Inter Variable, sans-serif"
    fontSize: "136px"
    fontWeight: 800
    lineHeight: 1.02
    letterSpacing: "-0.035em"
  headline:
    fontFamily: "Bricolage Grotesque Variable, Inter Variable, sans-serif"
    fontSize: "88px"
    fontWeight: 800
    lineHeight: 1.02
    letterSpacing: "-0.035em"
  statement:
    fontFamily: "Bricolage Grotesque Variable, Inter Variable, sans-serif"
    fontSize: "104px"
    fontWeight: 800
    lineHeight: 1.04
    letterSpacing: "-0.035em"
  body:
    fontFamily: "Inter Variable, system-ui, sans-serif"
    fontSize: "40px"
    fontWeight: 400
    lineHeight: 1.4
  code:
    fontFamily: "JetBrains Mono Variable, ui-monospace, monospace"
    fontSize: "40px"
    fontWeight: 400
    lineHeight: 1.45
  code-dense:
    fontFamily: "JetBrains Mono Variable, ui-monospace, monospace"
    fontSize: "30px"
    lineHeight: 1.45
  label:
    fontFamily: "JetBrains Mono Variable, ui-monospace, monospace"
    fontSize: "24px"
    fontWeight: 400
rounded:
  sm: "8px"
  md: "18px"
  lg: "20px"
  pill: "999px"
spacing:
  slide-x: "120px"
  slide-top: "150px"
  block: "48px"
  gap: "32px"
components:
  code-card:
    backgroundColor: "{colors.card}"
    textColor: "{colors.text}"
    typography: "{typography.code}"
    rounded: "{rounded.lg}"
    padding: "28px 40px 32px"
    width: "1560px"
  code-card-bar:
    backgroundColor: "{colors.card-bar}"
    textColor: "{colors.muted}"
    height: "64px"
  code-line-highlight:
    backgroundColor: "{colors.line-tint}"
  pill:
    textColor: "{colors.muted}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "4px 16px"
  pill-demo:
    backgroundColor: "{colors.attention-orange}"
    textColor: "{colors.card}"
    rounded: "{rounded.pill}"
  card:
    textColor: "{colors.muted}"
    rounded: "{rounded.md}"
    padding: "36px 36px 40px"
  bench-best-row:
    backgroundColor: "{colors.row-tint}"
    textColor: "{colors.text}"
  chapter-slide:
    backgroundColor: "{colors.signature-blue}"
    textColor: "{colors.on-brand}"
---

# Design System: C# Beneath the Surface

## Overview

**Creative North Star: "The Quiet Workbench"**

A clean, conventional dark conference deck where the code card is the hero and everything else steps back. Content slides sit on a deep navy that stays comfortable in a dark room; the signature blue fills only the title, chapter and statement slides, so the brighter field marks a new chapter and gives the eyes a break between dense code.

Wayfinding is always present but quiet: a mono running head with the slide counter and a breadcrumb, chapter slides with a numbered progress track, and a route of stops for agenda and recap. Orange is spent once per slide on the thing to look at.

Rejected: neon-on-black glow, IDE or terminal costumes beyond the code card's window bar, bright white canvases, decorative gradients.

**Key Characteristics:**
- Code at 40px (30px dense) on an editor-style card with one highlighted range
- Bricolage Grotesque headings, Inter body, JetBrains Mono for code, numbers and labels
- Signature blue for chapter structure, orange for a single point of attention
- Running head breadcrumb and chapter progress generated from the slide markup

## Colors

Deep navy and one confident blue, with orange held in reserve.

### Primary
- **Signature Blue** (#3c6d9d): full-bleed title, chapter and statement slides; bullet squares, table header rule, chart bars, link underlines.

### Tertiary
- **Attention Orange** (#ffa94d): what the audience should look at right now: the emphasized heading phrase, the gutter marker of the active code lines, the key benchmark number, profiler callouts, the current route stop, the live-demo pill. On the signature blue the underline switches to a lighter orange (#ffc27a) to keep contrast.

### Neutral
- **Workbench Navy** (#16283b): every content slide.
- **Card Ink** (#0f1d2c): code cards; **Card Bar** (#1b3047) its window bar.
- **Highlight Wash** (#22405f): highlighted code lines.
- **Text** (#e8eef4), **Muted** (#9fb6cc), **Faint** (#7f98b2): body, secondary text, separators.

### Named Rules
**The One Orange Rule.** White carries primary information, muted white supports it, blue gives structure, orange marks what to look at now. A slide has one dominant orange focus; small markers (the code gutter marker) may point at it. Orange is never a syntax colour or permanent chrome.

**The Blue Means Chapter Rule.** A full signature-blue background only appears on title, chapter and takeaway slides.

## Typography

**Display Font:** Bricolage Grotesque (800, tight tracking) for titles, headings, statements and quotes.
**Body Font:** Inter for running text and lists.
**Label/Mono Font:** JetBrains Mono for code, numbers in tables and charts, running heads and pills.

### Hierarchy
- **Display** (800, 136px, 1.02, -0.035em): title slide only.
- **Headline** (800, 88px, 1.02, -0.035em): slide titles; chapter titles at 112px.
- **Statement** (800, 104px, 1.04): punchline, question and takeaway slides; quotes at 64px/700.
- **Result** (800, 300px, 0.95, -0.05em): the single dominant number on a benchmark reveal.
- **Body** (400, 40px, 1.4): lists and prose; side commentary at 34px.
- **Code** (40px, 1.45; dense 30px): code cards; compare columns at 30px.
- **Label** (mono, 22–24px): running head, pills, table headers, chart labels.

## Layout

Fixed 1920×1080 canvas scaled by reveal.js. Slides pad 150px from the top and 120px left and right; the running head sits at 56px. Blocks below a title start 48px down. Two-column layouts: code + 520px commentary (64px gap), before/after halves (48px gap), figure + 460px legend (56px gap).

## Elevation & Depth

Mostly flat with one ambient shadow for objects that hold content.

**Shadow Vocabulary**
- `0 12px 32px rgba(0, 0, 0, 0.25)`: code cards and figure shots.

## Shapes

Code cards 20px radius, content cards 18px, figure shots 16px, pills fully round, small badges 8px. Borders are 2px in the line colour; the key card and callouts switch to orange.

## Components

- **Code card:** card ink, window bar with three monochrome dots and the file name from `data-file`, 40px code. The active range sits on the wash with an 8px orange gutter marker spanning the full card width; inactive lines stay at 62% opacity. Variants: `.dense` (30px), `.wide` (full width), `.numbered` (line numbers). Three layouts: full width, side by side (`.compare`, 30px, max ~40 characters per line), and with annotations (`.split`, 36px).
- **Compare:** before/after figures with a mono caption and a drawn − / + badge.
- **Benchmark table:** mono tabular numbers right-aligned, blue header rule, `baseline` tag drawn on the baseline row, best row on the row tint with the key value in orange.
- **Bars:** outlined bars for before, solid blue for after, one orange bar for the key result, direct mono value labels.
- **Figure:** screenshot with numbered orange callout frames and a matching numbered legend.
- **Quote:** bordered card like the reference card, large orange opening mark as the slide focus, display-face quote at 64px, source row under a hairline with the site in mono.
- **Cards:** bordered grid with a mono pill, title and text; one `.key` card in orange.
- **Takeaway:** `.takeaway`, one body-size line (38px, text colour) under a table or diagram for the qualification the result needs, such as what was measured or what it buys at 10,000 orders/s. The PR link stays in the `.source` footnote beneath it.
- **Pills:** mono, round; `.pending` dashed for missing evidence, `.demo` filled orange.
- **Chapter slide (signature):** signature blue, large title, faint oversized numeral and a segmented progress track (done, current, future). No running head, label or fraction: the numeral and track say it all.
- **Statement slides:** `.statement-slide` on navy for punchlines and audience questions, `.brand.statement-slide` on the signature blue for takeaways; one underlined phrase.
- **Result slide:** `.result-slide` with one orange number and a sentence saying what was measured, followed by the detailed table.
- **Route:** chapters as numbered stops on a dotted line; done stops blue, current orange.
- **Running head:** mono slide counter (optional, `data-slide-counter="off"` on `.slides`) plus chapter › topic breadcrumb; content slides only. The reveal.js progress bar is a 3px blue line.

## Do's and Don'ts

### Do:
- **Do** use fast fades (300ms) for content, a horizontal slide into chapters, `data-transition="none"` when only the highlight moves, auto-animate for refactorings, and fragments for benchmark and profiler reveals.
- **Do** keep one highlighted range per code slide and duplicate the slide (with `data-transition="none"`) to step through ranges, so the PDF keeps every step.
- **Do** mark missing measurements or PR links with a `.pill.pending`, never with invented values.
- **Do** keep code at 40px; use `.dense` (30px) only for code that must stay whole.
- **Do** encode before/after and baseline with marks (outline, −/+, `baseline` tag), not colour alone.

### Don't:
- **Don't** put a label or kicker above a slide title; wayfinding lives in the running head.
- **Don't** combine an orange title phrase with another orange focus on the same slide, or use orange as a token colour in code.
- **Don't** fill content slides with the signature blue.
