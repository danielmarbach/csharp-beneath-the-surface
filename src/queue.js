import { accent, blue, white, muted, text, box, line, diagram, sequence, frame } from './walkthrough.js';

function queue(stage) {
  const recovery = stage === 2, ceiling = stage === 3;
  const end = recovery || ceiling ? 1570 : 920;
  const axes = text(5, 42, 'Orders/s', muted, 30) + text(5, 367, 'Waiting', muted, 30) +
    sequence(3, i => text(210, 82 + 92 * i, ['11,000', '10,000', '9,000'][i], muted, 33, 'end')) +
    text(210, 410, '600k', muted, 33, 'end') + text(210, 556, 0, muted, 33, 'end') +
    line(270, 290, 1570, 290, blue) + line(270, 548, 1570, 548, blue) +
    sequence(3, i => text(270 + i * 650, 605, `${10 * i} min`, muted, 30, 'middle'));
  const rates = line(270, 163, end, 163, white) + text(305, 145, 'Arriving', white, 31) +
    line(270, 255, 920, 255, accent) + text(305, 237, 'Completing', accent, 31);
  const backlog = stage === 0 ? text(310, 485, 'What happens to the queue?', muted, 42) :
    line(270, 548, 920, 400, accent) + text(920, 373, '600,000', accent, 34, 'middle');
  const target = recovery ? line(920, 255, 920, 71, accent, true) + line(920, 71, end, 71, accent, true) +
    text(960, 48, 'Load-test target', accent, 32) + line(920, 400, end, 548, accent, true) : '';
  // 9,474/s sits 0.474 of the way from the 9,000 to the 10,000 gridline; the backlog keeps growing at 526/s.
  const short = ceiling ? line(920, 255, 920, 211, accent, true) + line(920, 211, end, 211, accent, true) +
    text(960, 198, '9,474', accent, 32) + line(920, 400, end, 322, accent, true) +
    text(end, 392, 'still growing', accent, 32, 'end') : '';
  return diagram('10,000 orders/s arriving, 9,000 completing.' + (stage ? ' After ten minutes 600,000 are waiting.' : '') +
    (recovery ? ' At 11,000 completions/s the backlog would clear in ten more minutes.' : '') +
    (ceiling ? ' At 9,474 completions/s the backlog still grows.' : ''), axes + rates + backlog + target + short, 628);
}

export const queueSteps = {
  baseline(original) {
    return [frame(original.title, queue(0), original.note, original.caption),
      frame('Another 1,000 orders every second', queue(1), 'The gap is a rate. The line below shows the orders still waiting.', 'At this rate, 60,000 more orders are waiting every minute.')];
  },
  backlog(original) {
    return [frame(original.title, queue(1), original.note, original.caption)];
  },
  ceiling(original) {
    return [{ ...frame(original.title, queue(3), original.note), takeaway: original.takeaway }];
  },
  target(original) {
    return [frame(original.title, queue(2), original.note, original.caption)];
  },
  budget(original) {
    return [1, 2, 3, 4].map(count => frame(original.title, diagram('Illustrative CPU budget in units per order',
      sequence(count, i => {
        const y = 45 + i * 130, value = [100, 94, 89, 81][i], color = i === 3 ? accent : blue;
        return text(12, y + 49, ['Baseline', 'Receive body −6', 'Delayed send −5', 'Dispatch −8'][i]) +
          box(400, y, value * 11, 65, color, color) + text(430 + value * 11, y + 47, value);
      }) + line(1300, 20, 1300, 520, white, true) + text(1300, 562, 'Target 81.8', white, 32, 'middle')),
      count === 1 ? original.note : ['','', 'Remove six units of copying.', 'Remove five units of temporary buffer work.', 'Eight more units in dispatch take us below the target. Now test it.'][count], original.caption))
      .map(step => ({ ...step, takeaway: original.takeaway }));
  },
};
