import { accent, blue, white, muted, text, box, line, diagram, strip, sequence, code, frame, only60, struck } from './walkthrough.js';
import { dayWrite, workedGuid } from './comb-guid.js';
import { delayWalkthrough } from './rabbit-delay.js';

function orderMap(focus, visited = []) {
  const stages = ['Receive body', 'Dispatch', 'Saga ID', 'Delayed send'];
  return diagram('One order through the worker. Saga creation and delayed delivery are optional.',
    text(10, 72, 'One incoming order', muted) +
    stages.map((stage, i) => {
      const x = 10 + i * 421;
      const color = i === focus ? accent : white;
      const done = visited.includes(i) && i !== focus;
      return box(x, 195, 350, 142, done ? blue : color, done ? blue : 'none') + text(x + 175, 282, stage, color, 39, 'middle') +
        (i < 3 ? text(x + 386, 282, '→', muted, 48, 'middle') : '') +
        text(x + 175, 411, ['SDK', 'Pipeline', 'New saga only', 'If delayed'][i], muted, 33, 'middle');
    }).join(''));
}

// visited: stages earlier chapters already covered, drawn filled like a finished chapter in the track.
export const orderStep = (focus, title, note, caption = '', visited = []) => frame(title, orderMap(focus, visited), note, caption);

function levelStorage(step) {
  const active = step !== 'caller' && step !== 'address';
  const writing = step === 'before' || step === 'after';
  const changed = step === 'after';
  const local = step === 'local' ? 0 : 3;
  const cell = (x, label, value, focus) => {
    const color = focus ? accent : white;
    return text(x, 39, label, muted, 31) + box(x, 65, 535, 137, focus ? accent : blue) +
      text(x + 24, 147, 'startingDelayLevel', color, 33) + text(x + 474, 156, value, color, 62, 'middle');
  };
  const link = step === 'caller' ? '' :
    line(566, 134, 1100, 134, writing ? accent : muted) +
    `<path d="M545 134 l25 -14 v28Z" fill="${writing ? accent : muted}"/>` +
    text(820, 109, writing ? 'Unsafe.Write' : 'state.Item3', writing ? accent : muted, 35, 'middle') +
    text(820, 188, changed ? 'wrote 3' : 'address', muted, 29, 'middle');
  return diagram('Caller’s out parameter: ' + (changed ? 3 : 0) + (active ? '. Static callback local: ' + local : ''),
    cell(5, 'Caller · out int', changed ? 3 : 0, changed || step === 'caller') + link +
    (active ? cell(1100, 'static void Action · local', local, step === 'found') :
      text(1120, 148, step === 'caller' ? 'Action not called yet' : 'Callback state', muted, 34)), 218);
}

function indexPages(ordered) {
  const inserts = ordered ? [5, 5, 5] : [3, 0, 4];
  return diagram('Three successive inserts into a saga ID index, ' +
    (ordered ? 'clustered on a recent page' : 'scattered across three pages'),
    text(20, 65, 'SQL Server · index ordered by saga ID', muted, 34) +
    sequence(6, page => {
      const x = 20 + page * 270;
      return box(x, 130, 235, 250, inserts.includes(page) ? accent : blue) +
        sequence(3, row => box(x + 20, 155 + row * 43, 195, 23, blue, blue)) +
        inserts.map((target, i) => target === page
          ? text(x + 47 + (ordered ? i * 70 : 70), 343, i + 1, accent, 50, 'middle')
          : '').join('');
    }) + text(20, 455, 'Leaf pages in key order →', muted, 34) +
    text(20, 550, '1, 2, 3', accent, 38) + text(220, 550, 'Three new sagas in arrival order', white, 38));
}

function concurrentWriters() {
  const row = (y, label, targets) => text(10, y + 162, label, white, 37) +
    sequence(6, i => box(350 + 215 * i, y + 105, 190, 86, targets.includes(i) ? accent : blue)) +
    targets.map((page, writer) => {
      const x = 445 + 430 * writer;
      const end = 445 + 215 * page + (page === 5 ? 55 * (writer - 1) : 0);
      return text(x, y + 34, `Writer ${'ABC'[writer]}`, muted, 32, 'middle') +
        line(x, y + 48, end, y + 105, white) + text(end, y + 162, 'ABC'[writer], accent, 34, 'middle');
    }).join('');
  return diagram('Three writers can spread across different leaf pages or compete for one recent page.',
    row(25, 'Random GUIDs', [0, 2, 4]) + row(310, 'CombGuid', [5, 5, 5]));
}

// The inherited method, rewritten in place. Unchanged lines keep their text so the eye only follows what moves.
const clock = `var now = DateTime.UtcNow;
var days = new TimeSpan(now.Ticks - BaseDateTicks);
var timeOfDay = now.TimeOfDay;`;
const scratch = `Span<byte> guidArray = stackalloc byte[16];
Guid.NewGuid().TryWriteBytes(guidArray);`;
const dayBytes = 'BinaryPrimitives.WriteUInt16BigEndian(guidArray[10..], (ushort)days.Days);';
const timeBytes = `var ticks = (long)(timeOfDay.TotalMilliseconds / 3.333333);
BinaryPrimitives.WriteUInt32BigEndian(guidArray[12..], (uint)ticks);`;
const oldMilliseconds = `var millisecondArray = BitConverter.GetBytes(
    (long)(timeOfDay.TotalMilliseconds / 3.333333));`;
const oldTimeCopy = 'Array.Copy(millisecondArray, millisecondArray.Length - 4, guidArray, 12, 4);';
const rewrite = [
  `var guidArray = Guid.NewGuid().ToByteArray();
${scratch}
${clock}
var daysArray = BitConverter.GetBytes(days.Days);
${oldMilliseconds}
Array.Reverse(daysArray);
Array.Reverse(millisecondArray);
Array.Copy(daysArray, daysArray.Length - 2, guidArray, 10, 2);
${oldTimeCopy}
return new Guid(guidArray);`,
  `${scratch}
${clock}
var daysArray = BitConverter.GetBytes(days.Days);
${oldMilliseconds}
Array.Reverse(daysArray);
Array.Reverse(millisecondArray);
Array.Copy(daysArray, daysArray.Length - 2, guidArray, 10, 2);
${dayBytes}
${oldTimeCopy}
return new Guid(guidArray);`,
  `${scratch}
${clock}
${oldMilliseconds}
Array.Reverse(millisecondArray);
${dayBytes}
${oldTimeCopy}
${timeBytes}
return new Guid(guidArray);`,
  `${scratch}
${clock}
${dayBytes}
${timeBytes}
return new Guid(guidArray);`,
];

const scratchOptions = `WriteCombBytes(new byte[16]);

var buffer = ArrayPool<byte>.Shared.Rent(16);
try { WriteCombBytes(buffer.AsSpan(0, 16)); }
finally { ArrayPool<byte>.Shared.Return(buffer); }

Span<byte> scratch = stackalloc byte[16];
WriteCombBytes(scratch);`;

const captureAttempt = `return string.Create(length, (delayInSeconds, address), static (span, state) =>
{
    // …
    for (var level = MaxLevel; level >= 0; level--) {
        if (bits[mask << level] && startingDelayLevel == 0)
            startingDelayLevel = level;
        span[index++] = bits[mask << level] ? '1' : '0';
        span[index++] = '.';
    }
    state.address.AsSpan().CopyTo(span[index..]);
});`;

const signature = `static string BuildKey(int delayInSeconds, string address,
                       out int startingDelayLevel)`;
const finalKey = `${signature}
{
    var delay = Math.Max(0, delayInSeconds);
    startingDelayLevel = BitOperations.Log2((uint)delay);
    var prefix = 2 * (MaxLevel + 1);
    return string.Create(prefix + address.Length, (delay, address), static (s, a) => {
        for (int level = MaxLevel, i = 0; level >= 0; level--) {
            s[i++] = ((a.delay >> level) & 1) != 0 ? '1' : '0';
            s[i++] = '.';
        }
        a.address.AsSpan().CopyTo(s[^a.address.Length..]);
    });
}`;

function slots(count) {
  return diagram('Eight inline key/value slots. The ninth entry goes into the dictionary.',
    sequence(8, i => box(15 + 157 * i, 45, 138, 92, blue, i < count ? blue : 'none') +
      text(84 + 157 * i, 104, i < count ? 'K/V' : i, white, 30, 'middle')) +
    text(1285, 102, count > 8 ? '→ Dictionary' : 'stash: null', count > 8 ? accent : muted, 35), 160);
}

export const hotPath = {
  core(original) {
    const orders = count => diagram('CPU slices interleaved on one core', text(300, 55, 'CPU', muted, 32) +
      sequence(count, i => {
        const x = 300 + 200 * i, y = 90 + i * 140;
        return text(10, y + 53, `Order ${i + 1}`) + box(x, y, 194, 80, blue, blue) +
          line(x + 200, y + 40, x + 600, y + 40, muted, true) + text(x + 400, y + 22, 'I/O wait', muted, 30, 'middle') +
          box(x + 600, y, 194, 80, blue, blue);
      }) + line(300, 490, 1540, 490) + text(1540, 550, 'Time →', muted, 30, 'end'));
    return [frame('What does the core do while we wait?', orders(1), 'Trace one order. Let the audience spot the idle gap.'),
      frame('The next order fills the gap', orders(3), original.note, original.caption),
      orderStep(-1, 'What runs in those CPU slices?', 'Follow one order. Not every order starts a saga or schedules a message.')];
  },
  allocations(original, source) {
    const view = lines => code(source, lines, 'CombGuid.cs', true);
    return [orderStep(2, 'This order starts a saga', 'Each worker should be able to generate an ID without a database round trip.',
        'A saga is stored workflow state: one row per order, keyed by this ID.'),
      frame('Where do random GUIDs land?', indexPages(false),
        'Follow three inserts in arrival order. An insert into an already full page can force a page split.',
        'Random keys can send consecutive inserts to unrelated pages.'),
      frame('Keep the randomness, add a timestamp', indexPages(true),
        'CombGuid puts time in the bytes SQL Server sorts first. This illustrates locality, not a guarantee of one page or strict ordering.',
        'CombGuid tends to group recent inserts. Within a time bucket, the random bytes decide the order.'),
      only60(frame('We copied the documentation, too', `<figure class="quote">
        <blockquote>The comb algorithm is designed to make the use of GUIDs as Primary Keys, Foreign Keys, and Indexes nearly as efficient as ints.</blockquote>
        <figcaption><a href="https://github.com/nhibernate/nhibernate-core/blob/4.0.4.GA/src/NHibernate/Id/GuidCombGenerator.cs">NHibernate · GuidCombGenerator</a>
        <span class="site">Jimmy Nilsson’s COMB strategy → NHibernate → <a href="https://github.com/Particular/NServiceBus/blob/master/src/NServiceBus.Core/IdGeneration/CombGuid.cs#L9-L13">NServiceBus</a></span></figcaption>
      </figure>`, 'We borrowed NHibernate’s implementation and its explanation. Notice the words “designed to”. This was the goal, not a result we measured.')),
      only60(frame('What if everyone writes at once?', concurrentWriters(),
        'Which pattern would you prefer with hundreds of writers? Random inserts can use free space on different pages. Clustering can concentrate contention. Jeff Moden challenges the blanket rule, not this specific implementation.',
        '<a href="https://www.youtube.com/watch?v=jx-FuNp4fOA&amp;t=2853s">Jeff Moden · GUIDs vs. Fragmentation</a> · Better locality can mean more writers competing for one page.')),
      frame('Two different performance questions', diagram('Index choice needs a database workload. Generation cost needs a C# benchmark.',
        text(20, 90, 'Does this key help our index?', white, 63) + text(20, 163, 'Measure the database workload.', muted, 40) +
        line(20, 262, 1610, 262, blue) + text(20, 385, 'What does it cost to generate?', accent, 63) +
        text(20, 458, 'Measure the C# method.', white, 40)),
        'I’m not settling a SQL Server indexing debate in a C# talk. Existing rows depend on this sort order, so we answer the second question and keep the bytes identical.',
        'The key format is a contract. We can change what it costs to produce, not what it looks like.'),
      frame('The implementation we inherited', view(''), 'Give the room a moment to read the original method before asking about allocations.'),
      frame('Count the temporary arrays', view(''), '“It worked. Years later we came back with a different question. If all we return is one Guid, how many arrays do we allocate along the way?”'),
      frame('One array for the GUID', view('1'), 'ToByteArray gives the caller a fresh array.'),
      frame('Two more for the timestamp', view('5-7'), original.note, original.caption),
      frame('Where do those bytes end up?', view('8-11'), 'Follow the final two bytes of days and four bytes of time.'),
      ...workedGuid()];
  },
  dayWrite,
  scratch(original) {
    const view = (lines, owner) => code(scratchOptions, lines, 'Three ways to get 16 bytes') + (owner ? strip(owner) : '');
    return [frame(original.title, view(''), 'Same consumer three times. Before reading on: who is responsible for each buffer afterwards?'),
      frame(original.title, view('1', 'heap    <strong>the GC</strong>, eventually'), 'A fresh array per call. Nobody has to remember anything. The collector pays later.'),
      frame(original.title, view('3-5', 'pool    <strong>you</strong>, in finally · may be larger, may hold old data'), original.note),
      frame(original.title, view('7-8', 'stack   <strong>nobody</strong> · gone when the method returns'),
        'Tiny synchronous scratch that never escapes the method. No heap allocation and nothing to give back.')];
  },
  guid(original) {
    const view = (state, lines, strike = '') => struck(strike, code(rewrite[state], lines, 'CombGuid.cs', true));
    return [frame('Give the GUID somewhere to write', view(0, '2-3', '1'),
        'Keep the inherited method on screen and replace one temporary at a time. A GUID always fits in 16 bytes, so the stack is enough. On .NET Framework the write goes through MemoryMarshal.TryWrite.'),
      frame('One big-endian write for the day', view(1, '12', '6 9 11'),
        'GetBytes, Reverse and copying the last two bytes is a big-endian write of the low 16 bits. Three lines and one array become one call. Same B5 77 at offsets 10 and 11.'),
      frame('The same move for the time', view(2, '11-12', '6 7 8 10'),
        'The low 32 bits of the time, big-endian, at offset 12. Same 00 94 50 C0.'),
      frame('The complete write', code(rewrite[3], '', 'CombGuid.cs · modern .NET, simplified', true), 'Nothing is left of GetBytes, Reverse or Array.Copy. Three arrays went with them.'),
      only60({ ...original, title: 'What about .NET Framework?' })];
  },
  pool(original) {
    const states = ['A typical save', 'One enormous save', 'The next small save'];
    const writer = count => diagram('The pool retains a large buffer after a single outlier', sequence(count, i => {
      const y = 58 + 173 * i, width = i ? 1110 : 290;
      return text(0, y + 60, states[i], white, 35) + box(490, y, width, 94, muted) +
        box(500, y + 10, i === 1 ? 1090 : 135, 74, blue, blue) +
        (i === 2 ? text(690, y + 60, 'Unused capacity stays in the pool', accent, 34) : '');
    }));
    const capped = diagram('With a ceiling, the outlier overflows into unpooled chunks and the next small save gets a small buffer',
      text(0, 118, states[1], white, 35) + box(490, 58, 520, 94, muted) + box(500, 68, 500, 74, blue, blue) +
      text(1045, 121, '→', muted, 44) + sequence(3, i => box(1110 + 160 * i, 68, 140, 74, accent)) +
      text(490, 205, 'Rented, up to 1M chars', muted, 30) + text(1110, 205, 'Chunks, never pooled', accent, 30) +
      text(0, 408, states[2], white, 35) + box(490, 348, 290, 94, muted) + box(500, 358, 135, 74, blue, blue) +
      text(830, 408, 'Small again', white, 35), 480);
    return [frame('What does the writer keep?', writer(1), 'Blue is the JSON. The outline is the writer’s capacity.'),
      frame('One outlier grows the buffer', writer(2), 'The old pool retained the writer and its backing array.'),
      frame('A small save inherits the giant buffer', writer(3), 'SqlClient copied the full array, even when Size was much smaller.'),
      frame('201 characters. A 4.2 MB copy.', diagram('The old SQL parameter path copied unused capacity too',
        text(20, 108, 'JSON length', muted) + text(20, 200, '201 chars', white, 68) +
        text(550, 203, '→', muted, 75) + text(790, 108, 'Array copied by SqlClient', muted) + text(790, 200, '4.2 MB', accent, 68), 260),
        'The first fix passed the exact string and stopped keeping large writers. The second fix is the one on the next slide.', '<a href="https://github.com/Particular/NServiceBus.Persistence.Sql/pull/2180">SQL Persistence #2180</a> · Original writer pool'),
      frame(original.title, capped, original.note, original.caption),
      only60({ ...original, title: 'The ceiling in code' })];
  },
  routing(original) {
    return [orderStep(3, 'Can the broker wait 13 seconds?', 'For years we used this topology to keep scheduling inside RabbitMQ without requiring a plugin.', '', [2]),
      ...delayWalkthrough(original),
      frame('One call has to answer two questions', code(signature + ';', '2', 'Routing key · simplified signature') +
        strip('return    …1.1.0.1.orders<br>out       <strong>?</strong>'), 'The caller needs the key and the level where routing begins.')];
  },
  key(original, source) {
    const body = source;
    return [frame('Write directly into the final string', code(body, '', 'Routing key · string only', true), 'Read the callback as a whole. Notice that the state only carries the delay and address.'),
      frame(original.title, code(body, '1-2', 'Routing key · string only', true), original.note, 'return: …1.1.0.1.orders &nbsp; · &nbsp; out: ?'),
      frame('We pass the first 1 anyway', code(captureAttempt, '5-6', 'Routing key · excerpt', true),
        '“While we’re writing the string, we’ll spot the first set bit anyway. We might as well remember which level that was. How hard can that be?”',
        'return: …1.1.0.1.orders &nbsp; · &nbsp; out: ?'),
      frame('The callback can’t reach the caller', code(captureAttempt, '5-6', 'Routing key · excerpt', true) +
        strip('<strong>error CS1628</strong>: Cannot use ref, out, or in parameter \'startingDelayLevel\'<br>inside an anonymous method, lambda expression, … or local function'),
        'An out parameter is the caller’s storage. A lambda cannot capture it, static or not. So what can we hand the callback instead?')];
  },
  pointer(original, source) {
    const view = lines => code(source, lines, 'CalculateRoutingKey · excerpt', true);
    return [
      frame(original.title, view('1') + levelStorage('caller'), original.note),
      frame('Pass the address, not the value', view('4-6') + levelStorage('address'),
        'The state tuple contains a copy of the address. It still points at the caller’s integer.'),
    ];
  },
  callback(original, source) {
    const view = lines => code(source, lines, 'Action · loop and string writes omitted', true);
    return [
      frame(original.title, view('1-4') + levelStorage('local'), original.note),
      frame('The callback found level 3. Who knows?', view('5') + levelStorage('found'),
        'Stop here. The key is ready, but the caller’s out parameter is still zero. Action returns void and captures nothing.'),
      frame('Watch the caller’s variable', view('6') + levelStorage('before'),
        'Follow the pointer from the state tuple back to its target. What changes when this line runs?'),
      frame('Watch the caller’s variable', view('6') + levelStorage('after'),
        'The address did not change. We wrote 3 into the caller’s storage from inside a static local function. No capture and no return value.'),
      frame('What keeps that address valid?', code(`fixed (int* p = &startingDelayLevel)
{
    return string.Create(length, (delay, address, (nint)p), Action);
}`, '3', 'Synchronous callback · simplified', true) + strip('Action must finish <strong>before we leave fixed</strong>.'),
        'string.Create invokes Action synchronously. Passing a pointer as an integer does not extend its lifetime. It must not escape the fixed block.'),
    ];
  },
  independent(original) {
    return [frame('Which inputs does each answer need?', diagram('Delay determines the level. Delay and address determine the key.',
      text(20, 154, 'delayInSeconds') + text(20, 443, 'address') + line(390, 140, 1000, 140, accent) +
      line(570, 140, 940, 420) + line(390, 430, 1000, 430) + text(1000, 154, '→ startingDelayLevel', accent) + text(1000, 443, '→ routingKey')),
      'The starting level never depended on the string. Compute it before the callback.'), original,
      frame('Two answers, no pointer', code(finalKey, '', 'Routing key · simplified', true), 'Read the complete implementation. The callback only writes characters.')];
  },
  bag(original) {
    const graph = count => diagram('A bag allocates a dictionary, buckets and entries on first write', sequence(count, i => {
      const y = 32 + i * 135;
      return text(10, y + 60, `Bag ${i + 1}`) + text(190, y + 60, '→') + box(280, y, 420, 90, blue, blue) +
        text(490, y + 59, 'Dictionary', white, 36, 'middle') + text(750, y + 60, '→') + box(856, y, 320, 90, muted) +
        text(1016, y + 59, 'buckets[]', white, 34, 'middle') + box(1220, y, 370, 90, muted) + text(1405, y + 59, 'entries[]', white, 34, 'middle');
    }));
    const stages = counts => diagram('Dispatch runs four pipeline stages. Each stage carries its own context bag' +
      (counts ? ' holding at most two entries at a time.' : '.'),
      text(10, 72, 'Dispatch · one incoming order', muted) +
      ['Transport receive', 'Incoming message', 'Invoke handler', 'Outgoing'].map((stage, i) => {
        const x = 10 + i * 421;
        return box(x, 150, 350, 120, white) + text(x + 175, 223, stage, white, 31, 'middle') +
          (i < 3 ? text(x + 386, 223, '→', muted, 48, 'middle') : '') +
          line(x + 175, 270, x + 175, 320, muted) + box(x + 95, 320, 160, 84, blue, counts ? 'none' : blue) +
          text(x + 175, 374, counts ? ['0–2', '0–2', '0–2', '0–1'][i] : 'bag', counts ? accent : white, counts ? 40 : 32, 'middle');
      }).join('') + (counts ? text(10, 492, 'Entries held at the same time, traced', accent, 34) : ''), 520);
    return [orderStep(1, 'What travels with an order?', 'The pipeline passes context through its stages.', '', [2, 3]),
      frame('Dispatch is four stages', stages(false), 'Every stage gets its own context, and every context is a bag. Four per incoming order. Sending or replying creates up to six more.',
        'context.Extensions.Set(activity) · any behavior can put state into the bag of its stage.'),
      frame(original.title, stages(true), original.note, original.caption),
      frame('The first write creates three objects', graph(1), 'The original stash was a lazy dictionary. An untouched bag allocated no dictionary.'),
      frame('Each written bag pays again', graph(4), 'Illustration only. Not every context gets an entry.', 'If all four bags get a first write, that’s four dictionaries and eight arrays.')];
  },
  inline(original, source) {
    return [frame('Eight slots, even when empty', diagram('Each slot has a key and a value reference',
      sequence(8, i => box(15 + i * 202, 100, 180, 166, blue) + text(105 + i * 202, 165, 'Key', muted, 33, 'middle') + text(105 + i * 202, 227, 'Value', muted, 33, 'middle')) +
      text(820, 420, '8 × 2 references × 8 bytes = 128 bytes', accent, 48, 'middle')), 'On a 64-bit runtime. Eight leaves room for user code. Measure how many bags stay empty.'),
      frame(original.title, code(source.replaceAll('\n\n', '\n'), '3-5', 'ContextBag.cs', true) + slots(2), original.note)];
  },
  overflow(original, source) {
    return [2, 9].map(count => frame(count === 2 ? 'Two entries stay inside the bag' : original.title,
      code(source, count === 2 ? '3' : '7', 'ContextBag.cs', true) + slots(count), count === 2 ? 'After checking for an existing key, fill the next slot.' : original.note));
  },
  lookup(original) {
    return [frame('What would you rather maintain?', code(`for (var i = 0; i < count; i++)
    if (slots[i].Key == key) return slots[i].Value;`, '', 'Inline array · lookup excerpt') +
      code(`if (slot0.Key == key) return slot0.Value;
if (slot1.Key == key) return slot1.Value;
if (slot2.Key == key) return slot2.Value;
if (slot3.Key == key) return slot3.Value;`, '', 'Four slots · unrolled excerpt'), 'Repeat this choice for removal, merging and clearing. Then reveal the measured difference.'), original];
  },
};
