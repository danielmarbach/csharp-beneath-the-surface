# Slide changes

Leave `slides.pdf` and `slides-60.pdf` to CI. `.github/workflows/publish.yml` exports and commits both PDFs on pushes to `main`. Only export locally when explicitly requested or when testing the PDF export itself.

For routine changes, run `npm run build` and check the affected slides in both web editions: the default 50-minute deck and `?minutes=60`.
