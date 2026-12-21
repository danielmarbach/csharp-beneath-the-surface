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

decorateSlides(document.querySelector('.reveal .slides'));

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

  transition: 'slide',
  backgroundTransition: 'fade',

  highlight: { escapeHTML: false },

  plugins: [Zoom, Notes, Markdown, Highlight],
});
