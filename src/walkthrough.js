const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

export function code(source, lines = '', file = 'C#', dense = false) {
  return `<div class="code-card wide${dense ? ' dense' : ''}" data-file="${escape(file)}"><pre><code class="language-csharp" data-trim data-noescape data-line-numbers="${lines}">${escape(source)}</code></pre></div>`;
}

export function frame(title, body, note, caption = '') {
  return { title, body, note, caption };
}

export const only60 = step => ({ ...step, only: '60' });
export const withTakeaway = (step, takeaway) => ({ ...step, takeaway });

// Lines are 1-based rows of the rendered card; see the [data-strike] rules in theme.css.
export const struck = (lines, card) => `<div data-strike="${lines}">${card}</div>`;

// Each click is a real slide so the PDF keeps the same intermediate states.
export function expandWalkthroughs(root, sequences) {
  for (const slide of root.querySelectorAll('[data-walk]')) {
    const notes = slide.querySelector('.notes');
    const original = frame(slide.querySelector('h2')?.innerHTML,
      slide.querySelector('.code-card, .drawing, .bench')?.outerHTML,
      notes.innerHTML, slide.querySelector('.source')?.innerHTML);
    original.takeaway = slide.querySelector('.takeaway')?.innerHTML;
    const source = slide.querySelector('code')?.textContent;
    const steps = sequences[slide.dataset.walk](original, source);
    const slides = steps.map(({title, body, note, caption, takeaway, only}, index) => {
      const step = slide.cloneNode(false);
      if (index) step.dataset.transition = 'none';
      if (only) step.dataset.only = only;
      step.innerHTML = `<h2>${title}</h2>${body}${takeaway ? `<p class="takeaway">${takeaway}</p>` : ''}${caption ? `<div class="source">${caption}</div>` : ''}<aside class="notes">${note}</aside>`;
      return step;
    });
    slide.replaceWith(...slides);
  }
}

export const accent = '#ffa94d', blue = '#3c6d9d', white = '#e8eef4', muted = '#9fb6cc';
export const text = (x, y, value, color = white, size = 38, align = 'start') =>
  `<text x="${x}" y="${y}" fill="${color}" font-size="${size}" text-anchor="${align}">${escape(String(value))}</text>`;
export const box = (x, y, w, h, stroke = blue, fill = 'none') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" stroke="${stroke}" fill="${fill}" stroke-width="4"/>`;
export const line = (x, y, endX, endY, color = muted, dashed = false) =>
  `<path d="M${x} ${y} L${endX} ${endY}" fill="none" stroke="${color}" stroke-width="5"${dashed ? ' stroke-dasharray="16 12"' : ''}/>`;
export const diagram = (label, shapes, height = 570) =>
  `<svg class="drawing" style="height:${height}px" viewBox="0 0 1640 ${height}" role="img" aria-label="${escape(label)}">${shapes}</svg>`;
export const strip = content => `<div class="anchor-strip">${content}</div>`;
export const sequence = (count, draw) => Array.from({ length: count }, (_, i) => draw(i)).join('');
