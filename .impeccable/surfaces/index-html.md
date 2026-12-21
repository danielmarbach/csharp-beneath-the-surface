---
version: 1
slug: "index-html"
primary_target: "index.html"
related_targets: ["src/theme.css","src/main.js"]
---

## Scope

The reveal.js slide template for "C# Beneath the Surface": every slide type the talk needs, shown as a template gallery in `index.html`, styled by `src/theme.css`, with the syntax theme and the breadcrumb footer.

## Mode

Read. Attendees must understand code and measurements from the last row and on the recording.

## Audience and job

Experienced C# developers in a dark room, on the recording, or reading the PDF alone. They need to read code, see what changed, and trust the numbers.

## Proof

Code and BenchmarkDotNet results in this repo, upstream PR links. Template slides use clearly labelled sample data and "Pending" markers; no invented measurements.

## Constraints

1920×1080, dark navy content slides, `#3C6D9D` title/section/statement slides, orange only for the one point of attention, linear clicker navigation, decktape PDF, fonts bundled locally, breadcrumbs in the footer (never as an eyebrow above titles).

## Direction contract

- **THESIS:** The familiar dark conference deck done with real care: the code card is the hero, everything else steps back. It refuses novelty frames that compete with code.
- **OWN-WORLD:** Deep navy `#16283B` ground, editor-style code cards `#0F1D2C` with a filename tab and window dots, Inter for words, JetBrains Mono for code and numbers, `#3C6D9D` for structure and full-bleed title/section slides, orange `#FFA94D` as a single attention tint.
- **STORY:** Attendees see the title, follow the agenda, read each code card with one highlighted range, compare before/after, see the benchmark table with the winning row marked, and leave with takeaways and handles.
- **FIRST VIEWPORT:** A 76px Inter 800 title top-left with a short brand-blue rule under it, a 1560px code card below at 40px mono, the highlighted range tinted orange, a quiet footer with the breadcrumb on the left and the slide number on the right.
- **FORM:** The usual (canon, standing exit chosen by the speaker), seed:d91b5553b507ebbb.
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

## Open decisions

- No reference decks named; the craft bar is well-made conference decks in general.
