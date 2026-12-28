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
  const showCounter = root.dataset.slideCounter !== 'off';

  let chapterIndex = -1;
  slides.forEach((slide, i) => {
    if (slide.classList.contains('chapter-slide')) {
      chapterIndex = chapters.indexOf(slide);
      decorateChapter(slide, chapterIndex, chapters);
    }

    slide.querySelectorAll('.route').forEach((route) => fillRoute(route, chapters, chapterIndex));

    if (slide.classList.contains('no-head') || slide.classList.contains('chapter-slide')) return;

    const head = el('div', 'running-head');
    head.setAttribute('aria-hidden', 'true');
    const parts = [];
    if (showCounter) parts.push(el('span', 'count', `${pad(i + 1)}/${pad(total)}`));
    if (chapterIndex >= 0) parts.push(el('span', 'crumb', chapterTitle(chapters[chapterIndex])));
    if (slide.dataset.crumb) parts.push(el('span', 'crumb', slide.dataset.crumb));
    parts.forEach((part, j) => {
      if (j > 0) head.append(el('span', 'sep', parts[j - 1].className === 'count' ? '·' : '›'));
      head.append(part);
    });
    slide.prepend(head);
  });
}

function decorateChapter(slide, index, chapters) {
  const count = chapters.length;
  slide.classList.add('brand');
  slide.dataset.backgroundColor ??= '#3c6d9d';
  slide.dataset.transition ??= 'slide';
  slide.append(el('div', 'numeral', pad(index + 1)));

  const progress = el('div', 'progress-steps');
  progress.setAttribute('aria-label', `Chapter ${index + 1} of ${count}`);
  const track = el('div', 'track');
  for (let i = 0; i < count; i++) {
    const state = i < index ? 'done' : i === index ? 'current' : '';
    track.append(el('span', `${state}${'actStart' in chapters[i].dataset ? ' act-start' : ''}`.trim()));
  }
  progress.append(track);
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
