# Slide changes

## Review from the audience’s seat

Assume an experienced C# developer who hasn’t read `NARRATIVE.md` or `HANDOUT.md` and doesn’t know the libraries’ internals. Judge the rendered sequence, not just individual slides or the source. The speaker can explain why; the audience should be able to see what changed.

- Establish the problem before the optimization. Carry one concrete input through the example and show the resulting output or preserved contract.
- Give people time to orient themselves. When context matters, show the whole relevant method or diagram without highlighting first. Keep unchanged code and visual elements in place as attention moves. Return to the whole after the change.
- Make invisible work visible. Show where bytes land, who owns them, which call runs next, or which value changes. Prefer a visual step over another bullet or a smaller font. Don’t reveal the answer while asking the audience to predict it.
- Show what a benchmark measured and what it didn’t. Keep important qualifications visible from the back row. Distinguish measurements, illustrative numbers and targets.
- Treat extra clicks as teaching steps, not extra speaking time. Preserve the chapter budgets in both editions and make each step survive PDF export.

## Fresh-session review

For a re-review, look at the rendered deck in order **before reading speaker notes, the narrative or the handout**. For a local change, include the lead-in and the slide after it. For a full review, also check the 50-minute cut where the atomic chapter is omitted.

At each transition ask: What do I know so far? Where should I look? What did I just have to reconstruct from memory? Record the first confusing slide before consulting the notes. Then check intent and technical accuracy against the supporting material. Report the edition, slide number and title, the attendee’s likely question, and the smallest visual change that would answer it. Don’t edit during a review unless asked.

Use the CombGuid byte replacement and RabbitMQ `Unsafe.Write` caller/local reveal as reference sequences. Follow `DESIGN.md` for visual style and `PRODUCT.md` for audience and delivery constraints.

## Verification

Leave `slides.pdf` and `slides-60.pdf` to CI. `.github/workflows/publish.yml` exports and commits both PDFs on pushes to `main`. Only export locally when explicitly requested or when testing the PDF export itself.

For routine changes, run `npm run build` and check the affected slides in both web editions: the default 50-minute deck and `?minutes=60`.
