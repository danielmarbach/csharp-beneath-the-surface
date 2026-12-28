import { accent, blue, white, muted, text, box, line, diagram, strip, sequence, code, frame } from './walkthrough.js';
import { orderStep } from './hot-path.js';

function interleave(atomic) {
  const rows = atomic ? [
    ['Publish B in one exchange', '[B₁, B₂]', ''],
    ['', '[B₁, B₂]', 'Take both IDs'],
    ['', '[0, 0]', 'B₁ + B₂'],
  ] : [
    ['Write B₁', '[B₁, A₂]', ''],
    ['', '[B₁, A₂]', 'Read both IDs'],
    ['Write B₂', '[B₁, B₂]', 'B₁ + A₂'],
  ];
  return diagram('Starting with pair A, a writer publishes pair B while a reader takes a snapshot',
    text(40, 60, 'Writer', muted) + text(790, 60, 'Shared IDs', muted, 38, 'middle') + text(1150, 60, 'Reader', muted) +
    text(790, 146, '[A₁, A₂]', white, 42, 'middle') + rows.map(([writer, pair, reader], i) => {
      const y = 250 + i * 125;
      return text(40, y, writer, white, 35) + box(600, y - 66, 380, 94, blue, blue) +
        text(790, y, pair, white, 44, 'middle') + text(1150, y, reader, i === 2 ? accent : white, 41);
    }).join(''));
}

function history(step) {
  const cell = (x, y, value, focus) => box(x, y, 240, 125, focus ? accent : muted) + text(x + 120, y + 80, value, focus ? accent : white, 52, 'middle');
  return diagram('Timeout history in a queue compared with one replaceable slot',
    text(80, 78, 'Queue', muted) + text(1040, 78, 'Last timeout', muted) + line(840, 20, 840, 530) +
    cell(80, 155, 'A', step === 2) + (step > 0 ? cell(360, 155, 'B', false) : '') +
    cell(1040, 155, step === 0 ? 'A' : 'B', step === 1) +
    (step === 2 ? text(80, 410, 'A still recorded', accent) + text(1040, 410, 'A overwritten') : ''));
}

function segments(mode) {
  const single = mode === 'single', receive = mode === 'receive';
  const input = single ? box(415, 20, 490, 68, blue, blue) : sequence(3, i => box(415 + 170 * i, 20, 148, 68, blue, blue));
  return diagram('Ownership of the bytes before and after conversion',
    text(0, 68, receive ? 'AMQP' : 'Caller') + input + text(0, 233, 'MessageBody') +
    (single ? line(657, 88, 657, 194, accent) + text(657, 235, 'Same bytes', accent, 37, 'middle') + text(1020, 155, 'No copy', white, 45) :
      box(415, 185, 490, 68, accent) + text(657, 151, '↓', accent, 49, 'middle') +
      (receive ? line(960, 5, 960, 280, muted, true) + text(1005, 70, 'Release') + text(1005, 234, 'Copy survives', accent) :
        text(965, 228, 'Only on conversion', accent))), 285);
}

function factory(original, source, mode) {
  const descriptions = {single: 'Send · keep the caller’s memory', multiple: 'Send · wait until conversion', receive: 'Receive · copy before release'};
  return [frame(original.title, segments(mode) + code(source, String(source.split('\n').length), descriptions[mode], true), original.note)];
}

export const ownership = {
  pair(original) {
    return [original, frame('Can a reader see half an update?', interleave(false), 'Hypothetical two-field implementation. A and B are different timeouts, each with two possible reply IDs.', 'The reader saw a pair that belonged to neither timeout.')];
  },
  exchange(original) {
    return [original, frame('The reader takes a complete pair', interleave(true), 'Replay the same interleaving. The exchange publishes both fields and the reader takes them together.', 'Explicit layout gives two views. Interlocked.Exchange makes the update atomic.')];
  },
  history(original) {
    return ['A times out', 'B times out before A replies', 'Now A’s reply arrives'].map((title, i) =>
      frame(title, history(i), i === 2 ? original.note : 'Compare the two histories after this event.', i === 2 ? original.caption : ''));
  },
  body(original) {
    return [orderStep(0, 'Every message has a body', 'Return to the receive side. Which bytes can we avoid copying?', '', [1, 2, 3]), original];
  },
  cached(original, source) {
    const view = (lines, answer = '') => code(source, lines, 'ServiceBusMessage') + answer;
    return [frame(original.title, view('2-3'), original.note, original.caption),
      frame('A cache answers with the old bytes', view('4', strip('caller expects   →   [42]<br>cached getter    →   <strong>the bytes from the first read</strong>')),
        'The raw AMQP message is public API. A cached body would silently ignore the replacement. The getter cannot know whether somebody changed the bytes underneath it.')];
  },
  single: (original, source) => factory(original, source, 'single'),
  multiple: (original, source) => factory(original, source, 'multiple'),
  receive: (original, source) => factory(original, source, 'receive'),
  resize(original) {
    return [frame('Which copy did we measure?', diagram('Receive path: repeatedly grow a buffer or allocate the final size once.',
      text(0, 100, 'Grow') + sequence(3, i => box(380 + i * 390, 35, 100 + 100 * i, 98, blue, blue) +
        (i < 2 ? text(680 + i * 390, 107, '→') : '')) + text(0, 320, 'Pre-size') + box(1160, 255, 300, 98, accent) +
      text(380, 320, 'Count bytes first', muted) + line(820, 300, 1110, 300, muted, true), 415) +
      strip('Receive: <strong>keep the copy</strong>, remove the growth.'), 'We are measuring the follow-up, not the entire redesign.'), original];
  },
};
