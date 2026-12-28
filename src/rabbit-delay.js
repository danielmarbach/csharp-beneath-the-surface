import { accent, blue, white, muted, text, box, line, diagram, frame, withTakeaway } from './walkthrough.js';

const bits = (13).toString(2).padStart(28, '0');
const key = `${[...bits].join('.')}.orders`;
const levels = [...bits.slice(-4)].map((bit, i) => ({ bit, level: 3 - i, seconds: 2 ** (3 - i) }));

function fullKey() {
  return diagram(`The full routing key for a 13-second delay: ${key}`,
    text(20, 80, '13 seconds', white, 54) + text(20, 158, '28 delay levels · one bit and one dot per level', muted, 38) +
    text(20, 300, key.slice(0, 48), muted, 42) + text(1230, 300, key.slice(48, 56), accent, 42) +
    text(1432, 300, 'orders', white, 42) + line(20, 345, 1210, 345, blue) +
    text(20, 405, '24 leading zeroes', muted, 36) + line(1230, 345, 1420, 345, accent) +
    text(1420, 405, 'Levels 3 → 0', accent, 36, 'end') +
    text(20, 540, '56 characters before the destination', white, 42));
}

function route(step) {
  const path = levels.map(({ bit, level, seconds }, i) => {
    const x = i * 333 + 8;
    const color = i === step ? accent : i < step ? white : muted;
    const exchange = text(x + 127, 60, bit, color, 57, 'middle') + box(x, 105, 254, 100, color) +
      text(x + 127, 168, `Level ${level}`, color, 35, 'middle');
    const queueColor = bit === '1' && i <= step ? color : blue;
    const queue = box(x, 328, 254, 99, queueColor, i <= step && bit === '1' ? blue : 'none') +
      text(x + 127, 391, `TTL ${seconds}s`, bit === '1' ? white : muted, 35, 'middle');
    if (i > step) return exchange + queue;
    const hop = bit === '0' ? line(x + 254, 155, x + 321, 155, color) :
      text(x + 127, 282, '↓', color, 54, 'middle') +
      `<path d="M${x + 254} 377 h38 V155 h29" fill="none" stroke="${color}" stroke-width="5"/>`;
    return exchange + queue + hop + `<path d="M${x + 313} 141 l19 14 -19 14Z" fill="${color}"/>`;
  }).join('');
  const end = step === 3 ? accent : muted;
  return diagram('13 seconds: wait 8 seconds, wait 4, bypass 2, wait 1, then route to orders.', path +
    box(1340, 105, 280, 100, end) + text(1480, 168, 'Delivery', end, 36, 'middle') +
    text(1480, 282, '↓', end, 54, 'middle') + box(1340, 328, 280, 99, end) +
    text(1480, 391, 'orders', end, 38, 'middle') +
    text(8, 539, 'Exchanges above · queues below', muted, 32) +
    text(1620, 539, ['8s', '8 + 4 = 12s', '8 + 4 + 0 = 12s', '8 + 4 + 0 + 1 = 13s'][step], accent, 39, 'end'));
}

export function delayWalkthrough(lowBits) {
  const wait = '1 → wait in the queue. On expiry, RabbitMQ dead-letters the message to the next exchange.';
  return [
    frame('How long is the key for 13 seconds?', fullKey(),
      'In 2017 we wanted the broker to hold delayed messages without a plugin or a running endpoint. For years this was how our RabbitMQ transport did it. Each topic exchange checks its own dot-separated bit using wildcard bindings. The routing key stays intact.',
      '<a href="https://docs.particular.net/transports/rabbitmq/delayed-delivery">NServiceBus RabbitMQ transport</a> · 28 exchange/queue pairs plus a delivery exchange.'),
    lowBits,
    frame('Publish at the first 1', route(0), 'Skip the 24 leading zeroes. The first set bit sends us to the level 3 exchange. Expiry is how the message moves forward, not a processing failure.', wait),
    frame('Same key, next bit', route(1), 'Level 2 matches another 1. Its queue has a four-second message TTL. It dead-letters to level 1.', wait),
    frame('A zero bypasses the queue', route(2), 'The two-second queue never sees this message. Its exchange routes straight to level 0.', '0 → route directly to the next exchange. No wait and no dead-letter hop.'),
    withTakeaway(frame('One last second, then delivery', route(3), 'The last queue dead-letters to the delivery exchange. It uses the destination suffix to route to orders. These are configured waits, not a precise delivery guarantee.'),
      'The sender needs two things: the full routing key, and the level to publish to.'),
  ];
}
