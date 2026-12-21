const pad = (n) => String(n).padStart(2, '0');

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

const chapterTitle = (slide) =>
  slide.dataset.short ?? slide.querySelector('h2')?.textContent.trim() ?? '';

// Slides only declare content; chapter-slide starts a chapter and data-crumb names the topic.
export function decorateSlides(root) {
  const slides = [...root.querySelectorAll('section')].filter(
    (s) => !s.querySelector(':scope > section') && s.dataset.visibility !== 'hidden',
  );
  const chapters = slides.filter((s) => s.classList.contains('chapter-slide'));
  const total = slides.length;

  let chapterIndex = -1;
  slides.forEach((slide, i) => {
    if (slide.classList.contains('chapter-slide')) {
      chapterIndex = chapters.indexOf(slide);
      decorateChapter(slide, chapterIndex, chapters.length);
    }

    slide.querySelectorAll('.route').forEach((route) => fillRoute(route, chapters, chapterIndex));

    if (slide.classList.contains('no-head')) return;

    const head = el('div', 'running-head');
    head.setAttribute('aria-hidden', 'true');
    head.append(el('span', 'count', `${pad(i + 1)}/${pad(total)}`));
    const crumbs = [];
    if (chapterIndex >= 0) crumbs.push(chapterTitle(chapters[chapterIndex]));
    if (slide.dataset.crumb) crumbs.push(slide.dataset.crumb);
    crumbs.forEach((crumb, j) => {
      head.append(el('span', 'sep', j === 0 ? '·' : '›'));
      head.append(el('span', 'crumb', crumb));
    });
    slide.prepend(head);
  });
}

function decorateChapter(slide, index, count) {
  slide.classList.add('brand');
  slide.dataset.backgroundColor ??= '#3c6d9d';
  slide.append(el('div', 'numeral', pad(index + 1)));

  const progress = el('div', 'progress-steps');
  const label = el('div', 'label');
  label.append(el('span', '', `Chapter ${pad(index + 1)}`), el('span', '', `${index + 1} / ${count}`));
  const track = el('div', 'track');
  for (let i = 0; i < count; i++) {
    track.append(el('span', i < index ? 'done' : i === index ? 'current' : ''));
  }
  progress.append(label, track);
  slide.append(progress);
}

function fillRoute(route, chapters, chapterIndex) {
  const mode = route.dataset.progress ?? 'auto';
  route.style.setProperty('--stops', chapters.length);
  chapters.forEach((chapter, i) => {
    const done = mode === 'all' || (mode === 'auto' && i < chapterIndex);
    const current = mode === 'auto' && i === chapterIndex;
    const stop = el('div', `stop${done ? ' done' : ''}${current ? ' current' : ''}`);
    stop.append(el('b', '', i + 1), el('span', '', chapterTitle(chapter)));
    route.append(stop);
  });
}
