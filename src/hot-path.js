import { accent, blue, white, muted, text, box, line, diagram, strip, sequence, code, frame } from './walkthrough.js';
import { dayWrite, workedGuid } from './comb-guid.js';
import { delayWalkthrough } from './rabbit-delay.js';

function orderMap(focus) {
  const stages = ['Receive body', 'Dispatch', 'Saga ID', 'Delayed send'];
  return diagram('One order through the worker. Saga creation and delayed delivery are optional.',
    text(10, 72, 'One incoming order', muted) +
    stages.map((stage, i) => {
      const x = 10 + i * 421;
      const color = i === focus ? accent : white;
      return box(x, 195, 350, 142, color) + text(x + 175, 282, stage, color, 39, 'middle') +
        (i < 3 ? text(x + 386, 282, '→', muted, 48, 'middle') : '') +
        text(x + 175, 411, ['SDK', 'Pipeline', 'New saga only', 'If delayed'][i], muted, 33, 'middle');
    }).join(''));
}

export const orderStep = (focus, title, note) => frame(title, orderMap(focus), note);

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

const optimized = `var guid = Guid.NewGuid();
var now = DateTime.UtcNow;
var days = new TimeSpan(now.Ticks - BaseDateTicks);
var ticks = (long)(now.TimeOfDay.TotalMilliseconds / 3.333333);
Span<byte> bytes = stackalloc byte[16];
guid.TryWriteBytes(bytes);
BinaryPrimitives.WriteUInt16BigEndian(bytes[10..], unchecked((ushort)days.Days));
BinaryPrimitives.WriteUInt32BigEndian(bytes[12..], (uint)ticks);
return new Guid(bytes);`;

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
    const orders = count => diagram('CPU slices interleaved on one core', text(300, 55, 'CPU', accent, 32) +
      sequence(count, i => {
        const x = 300 + 200 * i, y = 90 + i * 140;
        return text(10, y + 53, `Order ${i + 1}`) + box(x, y, 194, 80, i ? blue : accent, i ? blue : accent) +
          line(x + 200, y + 40, x + 600, y + 40, muted, true) + text(x + 400, y + 22, 'I/O wait', muted, 30, 'middle') +
          box(x + 600, y, 194, 80, blue, blue);
      }) + line(300, 490, 1540, 490) + text(1540, 550, 'Time →', muted, 30, 'end'));
    return [frame('What does the core do while we wait?', orders(1), 'Trace one order. Let the audience spot the idle gap.'),
      frame('The next order fills the gap', orders(3), original.note, original.caption),
      orderStep(1, 'What runs in those CPU slices?', 'Follow one order. Not every order starts a saga or schedules a message.')];
  },
  allocations(original, source) {
    const view = lines => code(source, lines, 'CombGuid.cs', true);
    return [orderStep(2, 'This order starts a saga', 'Each worker should be able to generate an ID without a database round trip.'),
      frame('Where do random GUIDs land?', indexPages(false),
        'Follow three inserts in arrival order. An insert into an already full page can force a page split.',
        'Random keys can send consecutive inserts to unrelated pages.'),
      frame('Keep the randomness, add a timestamp', indexPages(true),
        'CombGuid puts time in the bytes SQL Server sorts first. This illustrates locality, not a guarantee of one page or strict ordering.',
        'CombGuid tends to group recent inserts. Within a time bucket, the random bytes decide the order.'),
      frame('We copied the documentation, too', `<figure class="quote">
        <blockquote>The comb algorithm is designed to make the use of GUIDs as Primary Keys, Foreign Keys, and Indexes nearly as efficient as ints.</blockquote>
        <figcaption><a href="https://github.com/nhibernate/nhibernate-core/blob/4.0.4.GA/src/NHibernate/Id/GuidCombGenerator.cs">NHibernate · GuidCombGenerator</a>
        <span class="site">Jimmy Nilsson’s COMB strategy → NHibernate → <a href="https://github.com/Particular/NServiceBus/blob/master/src/NServiceBus.Core/IdGeneration/CombGuid.cs#L9-L13">NServiceBus</a></span></figcaption>
      </figure>`, 'We borrowed NHibernate’s implementation and its explanation. Notice the words “designed to”. This was the goal, not a result we measured.'),
      frame('What if everyone writes at once?', concurrentWriters(),
        'Which pattern would you prefer with hundreds of writers? Random inserts can use free space on different pages. Clustering can concentrate contention. Jeff Moden challenges the blanket rule, not this specific implementation.',
        '<a href="https://www.youtube.com/watch?v=jx-FuNp4fOA&amp;t=2853s">Jeff Moden · GUIDs vs. Fragmentation</a> · Better locality can mean more writers competing for one page.'),
      frame('Two different performance questions', diagram('Index choice needs a database workload. Generation cost needs a C# benchmark.',
        text(20, 90, 'Does this key help our index?', white, 63) + text(20, 163, 'Measure the database workload.', muted, 40) +
        line(20, 262, 1610, 262, blue) + text(20, 385, 'What does it cost to generate?', accent, 63) +
        text(20, 458, 'Measure the C# method.', white, 40)),
        'I’m not settling a SQL Server indexing debate in a C# talk. We’re going to answer the second question, keeping the bytes identical.'),
      frame('The implementation we inherited', view(''), 'Give the room a moment to read the original method before asking about allocations.'),
      frame('Count the temporary arrays', view(''), '“It worked. Years later we came back with a different question. If all we return is one Guid, how many arrays do we allocate along the way?”'),
      frame('One array for the GUID', view('1'), 'ToByteArray gives the caller a fresh array.'),
      frame('Two more for the timestamp', view('5-7'), original.note, original.caption),
      frame('Where do those bytes end up?', view('8-11'), 'Follow the final two bytes of days and four bytes of time.'),
      ...workedGuid()];
  },
  dayWrite,
  guid(original) {
    const view = lines => code(optimized, lines, 'CombGuid · modern .NET, simplified', true);
    return [frame('Give the GUID somewhere to write', view('5-6'), 'A GUID always fits in the 16-byte span. No temporary array needed.'),
      frame('Write the low bytes in place', view('7-8'), 'Write the low 16 bits of the day count and the low 32 bits of the time directly in big-endian order.'),
      frame('The complete write', view(''), 'Compare with the original: no GetBytes, Reverse or Array.Copy.'),
      { ...original, title: 'What about .NET Framework?' }];
  },
  pool(original) {
    const states = ['A typical save', 'One enormous save', 'The next small save'];
    const writer = count => diagram('The pool retains a large buffer after a single outlier', sequence(count, i => {
      const y = 58 + 173 * i, width = i ? 1110 : 290;
      return text(0, y + 60, states[i], white, 35) + box(490, y, width, 94, muted) +
        box(500, y + 10, i === 1 ? 1090 : 135, 74, blue, blue) +
        (i === 2 ? text(690, y + 60, 'Unused capacity stays in the pool', accent, 34) : '');
    }));
    return [frame('What does the writer keep?', writer(1), 'Blue is the JSON. The outline is the writer’s capacity.'),
      frame('One outlier grows the buffer', writer(2), 'The old pool retained the writer and its backing array.'),
      frame('A small save inherits the giant buffer', writer(3), 'SqlClient copied the full array, even when Size was much smaller.'),
      frame('201 characters. A 4.2 MB copy.', diagram('The old SQL parameter path copied unused capacity too',
        text(20, 108, 'JSON length', muted) + text(20, 200, '201 chars', white, 68) +
        text(550, 203, '→', muted, 75) + text(790, 108, 'Array copied by SqlClient', muted) + text(790, 200, '4.2 MB', accent, 68) +
        line(20, 301, 1590, 301) + text(20, 405, 'First fix: pass the exact string.') + text(20, 490, 'Keep writers only up to 32K characters.')),
        'Separate the first fix from the subsequent bounded shared rentals.', '<a href="https://github.com/Particular/NServiceBus.Persistence.Sql/pull/2180">SQL Persistence #2180</a> · Original writer pool'), original];
  },
  routing(original) {
    return [orderStep(3, 'Can the broker wait 13 seconds?', 'For years we used this topology to keep scheduling inside RabbitMQ without requiring a plugin.'),
      ...delayWalkthrough(original),
      frame('One call has to answer two questions', code(signature + ';', '2', 'Routing key · simplified signature') +
        strip('return    …1.1.0.1.orders<br>out       <strong>?</strong>'), 'The caller needs the key and the level where routing begins.')];
  },
  key(original, source) {
    const body = source;
    return [frame('Write directly into the final string', code(body, '', 'Routing key · string only', true), 'Read the callback as a whole. Notice that the state only carries the delay and address.'),
      frame(original.title, code(body, '1-2', 'Routing key · string only', true), original.note, 'return: …1.1.0.1.orders &nbsp; · &nbsp; out: ?')];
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
    return [orderStep(1, 'What travels with an order?', 'The pipeline passes context through its stages.'),
      frame('A bag holds per-stage state', code('context.Extensions.Set(activity);\ncontext.Extensions.Set(transaction);', '', 'Example · context extensions'), 'These are example entries, not two new bags.'),
      frame('The first write creates three objects', graph(1), 'The original stash was a lazy dictionary. An untouched bag allocated no dictionary.'),
      frame('Each written bag pays again', graph(4), 'Illustration only. Not every context gets an entry.', 'If all four bags get a first write, that’s four dictionaries and eight arrays.'), original];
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
