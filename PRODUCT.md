# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Experienced C# developers who have already applied the standard performance advice (pooling, Span, fewer allocations) and need to go further. They meet the deck in three situations:

- **In the room:** a 50-minute advanced session on 11 March 2027 (room "Mission 2"), watching a projected deck from anywhere up to the last row.
- **On the recording:** the session may be recorded and distributed, so slides are also seen downscaled in a video player.
- **Afterwards:** reading the GitHub Pages version or the PDF on their own, without the speaker.

Their job: decide which low-level technique fits their bottleneck, and recognise when another round of micro-optimization is the wrong move compared to a redesign.

## Product Purpose

The deck for the talk "C# Beneath the Surface: Pushing Performance Beyond the Usual Limits". It shows how far C# can be pushed before re-platforming is warranted: allocation reduction through pooling and reuse, direct memory access with Span and related primitives, removing abstraction overhead, shifting work from runtime to compile time, and lesser-known runtime and language features. Success means attendees leave knowing how deep the rabbit hole goes and when to stop digging.

## Positioning

Techniques are drawn from real production libraries the speaker works on or contributes to (Azure SDK, RabbitMQ, NServiceBus), backed by code and measurements in this repository or by linked upstream pull requests, not by synthetic toy examples.

## Operating Context

- Presented from a laptop running the Vite dev or preview build, on projectors that are usually Full HD (1920×1080, matching the deck's native size).
- Rooms are large and often dark: a bright, mostly white screen is glaring and must be avoided.
- Navigation is strictly linear with a presenter clicker (Logitech Spotlight mapped to space / shift+space); vertical stacks are walked through with left/right, never up/down.
- Speaker notes view (`S`) is used during delivery.
- The same source produces the GitHub Pages site and a decktape PDF in CI; the PDF must make sense without animation and with fragments collapsed.

## Capabilities and Constraints

- reveal.js 6 bundled with Vite; fonts are bundled locally so the deck renders identically offline, in CI and on Pages.
- Fixed 1920×1080 canvas with reveal's scaling; content must not rely on viewport-dependent layout.
- Code is the primary content type. It must stay readable from the last row of a large room and on a downscaled recording, which caps how many lines and characters fit on one slide.
- Content is still being written; only an outline exists so far.

## Brand Commitments

Personal branding of Daniel Marbach: name plus Bluesky (@daniel.openplace.net), GitHub (danielmarbach) and LinkedIn. No headshot, logo or website. No employer, conference, or sponsor branding is required.

- Signature blue `#3C6D9D` is binding: it fills title, chapter and statement slides; content slides sit on a deep navy of the same hue.
- Orange is the single point of attention on a slide, never decoration or a syntax colour.
- Standing preference: a clean, conventional dark conference deck (editor-style code cards, running head with slide counter and breadcrumb, chapter slides with progress). Craft bar: the "Who is watching the watchers" deck (CloudBrew 2026) for polish and wayfinding, not for its imagery or identity.

## Evidence on Hand

- Code samples and benchmarks will live in this repository.
- External evidence comes from linked pull requests in upstream projects (e.g. Azure SDK, RabbitMQ client, NServiceBus).
- No benchmark numbers exist yet. Never invent measurements, speedups, allocation counts, or PR references; use clearly marked placeholders until real data is in the repo.

## Product Principles

1. Code legibility from the back row beats fitting more on a slide.
2. Every performance claim is backed by a measurement or a real PR.
3. Comfortable in a dark room: no glare, no large bright surfaces.
4. One idea per slide, revealed in the linear order the clicker drives.
5. The PDF and recording must stand on their own.

## Accessibility & Inclusion

- High legibility at distance: large code font, strong contrast between text and background without a bright overall canvas.
- Do not rely on colour alone to distinguish states in charts or diffs (colour-blind-safe encodings).
- Motion limited to what aids comprehension; the PDF export removes it entirely.
