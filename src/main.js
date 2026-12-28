import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import '@fontsource-variable/bricolage-grotesque';
import 'reveal.js/reveal.css';
import './theme.css';

import Reveal from 'reveal.js';
import Highlight from 'reveal.js/plugin/highlight';
import Markdown from 'reveal.js/plugin/markdown';
import Notes from 'reveal.js/plugin/notes';
import Zoom from 'reveal.js/plugin/zoom';

import { decorateSlides } from './decorate.js';
import { expandWalkthroughs } from './walkthrough.js';
import { hotPath } from './hot-path.js';
import { ownership } from './ownership.js';
import { startup } from './startup.js';
import { queueSteps } from './queue.js';

const root = document.querySelector('.reveal .slides');
const extended = new URLSearchParams(location.search).get('minutes') === '60';
root.querySelector('.edition').textContent = extended ? '60 minutes' : '50 minutes';

expandWalkthroughs(root, { ...hotPath, ...ownership, ...startup, ...queueSteps });
// After expanding, because a walkthrough can mark single steps as 60-minute only.
if (!extended) root.querySelectorAll('[data-only="60"]').forEach(slide => slide.remove());

for (const slide of root.querySelectorAll('section')) {
  const timing = extended ? slide.dataset.extended : slide.dataset.time;
  const notes = slide.querySelector('.notes');
  if (notes) notes.prepend(`${extended ? 60 : 50} min · ${timing ?? '00–05'} · `);
}
decorateSlides(root);

// Firefox blanks a speaker view that is reopened by name after a reload, so close it with the page.
let speakerView;
window.addEventListener('message', event => {
  if (typeof event.data === 'string' && event.data.includes('reveal-notes') && event.data.includes('connected')) {
    speakerView = event.source;
  }
});
window.addEventListener('pagehide', () => speakerView?.close());

// decktape looks for a global Reveal to drive the PDF export.
window.Reveal = Reveal;

Reveal.initialize({
  width: 1920,
  height: 1080,
  margin: 0.05,

  hash: true,
  controls: true,
  progress: true,
  mouseWheel: false,
  showNotes: false,
  slideNumber: false,
  fragmentInURL: true,

  center: false,
  loop: false,
  // Left/right (and clicker) walk through every slide, including vertical stacks.
  navigationMode: 'linear',

  // Chapter slides switch to 'slide' (see decorate.js); code steps use data-transition="none".
  transition: 'fade',
  transitionSpeed: 'fast',
  backgroundTransition: 'fade',
  autoAnimateDuration: 0.35,

  highlight: { escapeHTML: false },

  plugins: [Zoom, Notes, Markdown, Highlight],
});
