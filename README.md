# C# Beneath the Surface: Pushing Performance Beyond the Usual Limits

- **50 minutes:** [Slides](https://danielmarbach.github.io/csharp-beneath-the-surface/) · [PDF](slides.pdf)
- **60 minutes:** [Slides with atomic layout](https://danielmarbach.github.io/csharp-beneath-the-surface/?minutes=60) · [PDF](slides-60.pdf)
- **Handout:** [HANDOUT.md](HANDOUT.md)

## Abstract

C# is commonly seen as a high-level language with hard performance ceilings. When systems start slowing down, the reflex is often to blame the runtime and suggest rewriting critical parts in C, C++, or Rust.

But how far can you actually push C# before you need to consider a more fundamental redesign or re-platforming?

This session is for experienced C# developers who have tried the standard performance advice and need to go further. We'll briefly revisit allocation reduction through pooling and reuse, along with direct memory access using Span and related low-level primitives. Then we'll dig into more advanced techniques used in libraries such as the Azure SDK, RabbitMQ, and NServiceBus.

We'll look at removing abstraction overhead, shifting work from runtime to compile time, and using runtime and language features that don't get much attention. Just as importantly, we'll ask when redesign delivers more than another round of micro-optimization.

The goal is simple: understand how deep the rabbit hole goes, so you can push C# far beyond its perceived performance limits.

## Running the slides locally

Requires Node.js (see [`.node-version`](.node-version)). Fonts are bundled from npm, so the slides render the same offline.

```bash
npm install
npm run dev        # live-reloading dev server
npm run build      # static build into dist/
npm run preview    # serve dist/
npm run pdf        # 50-minute PDF (run build first)
npm run pdf -- slides-60.pdf 60  # 60-minute PDF
```

Navigation is linear: left/right (or a presenter clicker) walks through every slide, including vertical stacks. Press `S` for speaker notes, `Esc` for the overview.

## Slide template

`index.html` contains both editions. Append `?minutes=60` to the local URL for the longer talk. Mark extended-only slides with `data-only="60"`; `data-time` and `data-extended` set the chapter window in speaker notes. The design system is described in [`DESIGN.md`](DESIGN.md), the styles live in [`src/theme.css`](src/theme.css).

| Slide | Markup |
|---|---|
| Title | `<section class="brand title-slide no-head" data-background-color="#3c6d9d">` |
| Chapter | `<section class="chapter-slide" data-short="Short name"><h2>Title</h2></section>` (numeral and progress are added automatically) |
| Agenda / recap | `<div class="route" data-progress="none\|all\|auto"></div>` (stops come from the chapter slides) |
| Code | `<div class="code-card" data-file="File.cs"><pre><code class="language-csharp" data-trim data-noescape data-line-numbers="6-7">` (add `dense`, `wide`, `numbered`) |
| Code + commentary | `<div class="split">` with a code card and a list |
| Before / after | `<div class="compare">` with `<figure>` and `<figure class="after">` |
| Benchmark table | `<table class="bench">`, rows `.baseline` and `.best`, key cell `.key` |
| Benchmark bars | `<div class="bars">` with `.bar` (`.outline` for before, `.key` for the result) and `--value` widths |
| Profiler figure | `<div class="figure">` with `.shot` image, `.callout` frames and a numbered legend |
| Cards | `<div class="cards" style="--cols: 4">`, one `.key` card |
| Quote | `<figure class="quote">` with `<blockquote>` and a `<figcaption>` holding `.site` and the source link |
| Reference / PR | `<div class="reference">` with `.repo`, `.title`, `.url` |
| Punchline / question | `<section class="statement-slide"><p>Abstractions aren’t <u>free</u>.</p></section>` |
| Takeaway | `<section class="brand statement-slide" data-background-color="#3c6d9d">` |
| Benchmark reveal | `<section class="result-slide">` with `.result` (one big number) and `.what` |
| Refactoring | two slides with `data-auto-animate` and matching `data-id` on the `.code-card` and `pre` |

Content slides get a running head with the slide counter and a breadcrumb: the current chapter plus the slide's `data-crumb`. Turn the counter off with `data-slide-counter="off"` on `.slides`. Underline one heading phrase with `<u>` to mark the slide's focus. Mark missing evidence with `<span class="pill pending">`.

For a simple code reveal, duplicate the slide with a new `data-line-numbers` range and `data-transition="none"`. For longer sequences, `data-walk` selects a function in `src/hot-path.js`, `src/ownership.js`, `src/startup.js` or `src/queue.js`. Each function returns a series of frames. `src/walkthrough.js` turns those frames into slides before numbering, so the clicker and PDF follow the same steps. Timing and edition come from the original section.

## Publishing

Every push to `main` runs [`.github/workflows/publish.yml`](.github/workflows/publish.yml), which builds the deck, exports both PDFs with decktape, deploys to GitHub Pages and commits `slides.pdf` and `slides-60.pdf` back to `main`.
