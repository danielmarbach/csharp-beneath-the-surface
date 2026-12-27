# C# Beneath the Surface

The primary talk is **50 minutes** (matching the [March 2027 booking](PRODUCT.md)). For a **60-minute** slot, insert the optional **Atomic layout** chapter after `ContextBag` and give Act II and the close a little extra breathing room. Use the full slot for the talk, including the audience prompts. There’s no separate Q&A. The order service is hypothetical; the linked library measurements are real. Treat code as progressive reveals. Wait for answers at the opening, the routing key puzzle (`13 → 3`), and the closing calculation (`11,000/s`). Elsewhere, pause briefly and keep going.

| Act | Chapter | 50-min talk | 60-min talk |
| --- | --- | --- | --- |
| Frame | Why optimize? | 00–05 | 00–05 |
| Act I · Hot path | Scratch space & bounded pooling | 05–12 | 05–12 |
| Act I · Hot path | Routing keys | 12–18 | 12–19 |
| Act I · Hot path | Custom frugal structures (`ContextBag`) | 18–23 | 19–25 |
| Act I · Hot path | **Optional · Atomic layout** | Skip (in handout) | 25–30 |
| Act I · Hot path | Body ownership | 23–29 | 30–36 |
| Act II · Cold path | Prewired pipeline | 29–37 | 36–45 |
| Act II · Cold path | Source generation | 37–44 | 45–53 |
| Payoff | Are we catching up? | 44–50 | 53–60 |

## 00–05 · How much faster does the queue drain?

Start with an empty graph. Draw a line for orders arriving and another for orders completed.

“It's Monday morning. Our customers are placing 10,000 orders a second. We're processing 9,000. Yesterday we could keep up. Today, every minute we spend arguing about what to do, another 60,000 orders pile up.”

“If you showed me that graph on Monday morning and I opened up the GUID generator, I'd hope somebody would take the keyboard away from me. I'd start with I/O: cut redundant database calls, batch broker sends where latency allows.”

Give the room the part of the story that usually gets left out. In this scenario, **9,000 is where we land after that work**. The database and broker still have headroom. Under load, the workers are pinning every CPU core.

“Trace a single order and it still spends most of its time waiting on I/O. While it waits, what is the worker doing?”

Draw a second order in the gap, then a third. With enough orders in flight, the CPU slices between waits saturate every core. Zoom into those slices: the SDK copies a body, the transport builds a routing key, the pipeline invokes a handler. Each looks tiny alone. They all draw from the same per-order CPU budget.

“So I have good news. We made part of NServiceBus [330 times faster](https://particular.net/blog/pipeline-prewired-invokers). How long until the queue drains?”

Wait for someone to ask *what* got faster. Put the missing word on screen: **startup** — building the processing pipeline.

“I'd take that upgrade. I helped write it. But Monday's worker has been running since Friday.”

“Now someone on the team suggests rewriting the worker in Rust. Fair question. Before we rewrite a single line, which number on the board are we trying to move?”

Put the target under the graph: **sustained orders per second at our latency target** (hardware and order mix fixed). Underneath, write the lever we actually control:

**CPU cost per call × calls per order × orders per second**

[Why optimize working code?](https://www.planetgeek.ch/2026/10/27/why-would-you-optimize-this-code-at-all/) “As an app developer I can batch sends. As a library author I also ask: how much work do we force on you for every message in that batch?”

Frame the two acts cleanly on screen:
- **Act I (Hot path):** work we pay on every order — from a 16-byte ID up to owning the message body.
- **Act II (Cold path):** work we pay when a worker starts — and what happens when startup sits inside somebody's first order.

“Across both halves, I keep coming back to one question: **What do we already know, and what work can we stop doing because we know it?**”

Start with 16 bytes that never leave a method.

## 05–12 · Where will the next saga land? (and when to stop pooling)

Suppose every order starts a saga, a piece of persistent workflow state. We wanted to generate IDs independently, without asking SQL Server for the next number. So why not just use Guid.NewGuid()?

Show three successive inserts landing on different leaf pages of a SQL Server index ordered by saga ID. Keep the pages fixed and replay the inserts with CombGuid. SQL Server gives the trailing timestamp bytes priority, so recent inserts tend to cluster. IDs generated in the same time bucket need not sort in creation order.

**Spend 45–60 seconds on the assumption behind the code.** Show [NHibernate’s comment](https://github.com/nhibernate/nhibernate-core/blob/4.0.4.GA/src/NHibernate/Id/GuidCombGenerator.cs) beside the lineage: Jimmy Nilsson’s COMB strategy → NHibernate → [NServiceBus](https://github.com/Particular/NServiceBus/blob/master/src/NServiceBus.Core/IdGeneration/CombGuid.cs#L9-L13).

“We wanted to generate IDs ourselves and have recent inserts land close together. We borrowed the implementation from NHibernate. We even copied the documentation. See the words *designed to*? That was the goal.”

Replay the leaf pages with three concurrent writers. “Which picture would you prefer with hundreds of writers? Random inserts can use free space on different pages. Now look at those three writers trying to get at the same page.”

“[Jeff Moden](https://www.youtube.com/watch?v=jx-FuNp4fOA&t=2853s) spends a couple of hours challenging the conventional wisdom about GUIDs and fragmentation. I’ll spare you the two hours. Does this key help our index? We’d have to measure our database workload. What does it cost to generate? That one we can answer today.”

Show the entire original `CombGuid` method body without highlights. Let the audience read it before changing the title.

“It worked. Years later we came back with a different question. If all we return is one Guid, how many arrays do we allocate along the way?”

```csharp
var guidArray = Guid.NewGuid().ToByteArray();
var now = DateTime.UtcNow;
var days = new TimeSpan(now.Ticks - BaseDateTicks);
var timeOfDay = now.TimeOfDay;

var daysArray = BitConverter.GetBytes(days.Days);
var millisecondArray = BitConverter.GetBytes(
    (long)(timeOfDay.TotalMilliseconds / 3.333333));

Array.Reverse(daysArray);
Array.Reverse(millisecondArray);
Array.Copy(daysArray, daysArray.Length - 2, guidArray, 10, 2);
Array.Copy(millisecondArray, millisecondArray.Length - 4, guidArray, 12, 4);
return new Guid(guidArray);
```

Three temporary arrays per ID. At 10,000 IDs/s that is 30,000 arrays every second. Keep that count beside the graph.

“It's easy to look at this in a modern IDE and wonder why we didn't use spans. What could you write when you still had to support .NET Framework behind a common .NET Standard surface?”

The old code could ask a `Guid` for an array. What we wanted was to hand it somewhere to write. Moving from .NET Standard to multi-targeting runtimes directly let us use newer APIs where they existed. In [2022](https://github.com/Particular/NServiceBus/pull/6236) we targeted .NET Framework 4.7.2 and .NET Core 3.1 side by side.

Freeze one call to `Guid.NewGuid()`: `b9d0183c-9cc1-4eae-96b4-f058410ea2a2`. Set the clock to **2027-03-11 09:00:00 UTC**. Keep the GUID stationary while the final group changes:

- 46,455 days since 1900-01-01 → `B5 77` at offsets 10–11.
- 32,400,000 ms since midnight ÷ 3.333333, truncated → 9,720,000 → `00 94 50 C0` at offsets 12–15.

Follow the final six bytes down three different GUIDs generated one second apart. SQL Server compares those bytes first. Come back to this exact input after the rewrite.

Before touching the write, compare three ways to get scratch space. Same consumer, different ownership obligations:

```csharp
Fill(new byte[16]);

var buffer = ArrayPool<byte>.Shared.Rent(16);
try
{
    Fill(buffer.AsSpan(0, 16));
}
finally
{
    ArrayPool<byte>.Shared.Return(buffer);
}

Span<byte> scratch = stackalloc byte[16];
Fill(scratch);
```

Give the room a crisp rule of thumb:
- **Larger, reused buffers** with a clear return boundary → measure `ArrayPool<T>` (and remember: rentals can be larger than requested and hold stale bytes).
- **Tiny synchronous scratch** that never escapes the method → `stackalloc` skips both the heap allocation and the obligation to return anything.

Now reveal the actual write on each target:

```csharp
var newGuid = inputGuid;
Span<byte> guidArray = stackalloc byte[16];
#if NETCOREAPP
if (!newGuid.TryWriteBytes(guidArray))
#else
if (!MemoryMarshal.TryWrite(guidArray, ref newGuid))
#endif
{
    guidArray = newGuid.ToByteArray();
}
```

Framework uses `MemoryMarshal`; modern .NET calls `Guid.TryWriteBytes`. Both improve. Follow one other temporary — the day count on a little-endian machine:

```csharp
Span<byte> daysArray = stackalloc byte[sizeof(int)];
BinaryPrimitives.WriteInt32BigEndian(daysArray, days.Days);
daysArray.Slice(daysArray.Length - 2).CopyTo(guidArray.Slice(10, 2));
```

The day bytes still land at offsets 10 and 11 because SQL Server weights the trailing bytes of a GUID when sorting. Show `00 00 B5 77` beneath the write, then copy `B5 77` into the GUID. Reveal both implementations’ output for the frozen inputs: `b9d0183c-9cc1-4eae-96b4-b577009450c0`. “Same 16 bytes. Three fewer allocations.” ULID or `Guid.CreateVersion7()` (.NET 9) are great for a greenfield ID scheme, not drop-in promises to preserve existing SQL Server sort order.

**Reveal the [CombGuid benchmark](https://github.com/Particular/NServiceBus/pull/6236).** On .NET 6 mean time dropped from **129.5 to 103.6 ns**; on .NET Framework 4.8 from **227.6 to 177.6 ns**. Both went from **104 B to zero measured allocation** per call (benchmark runtimes, distinct from the multi-targeted TFMs above).

Zero heap allocations on both runtimes is a clean pattern you can repeat across a hot path. Put it on our graph honestly: at 10,000 IDs/s that removes ~1.04 MB/s of allocation, while the .NET 6 CPU delta is only ~0.26 ms per second before wider GC effects. Happy to merge it — not enough to drain the queue by itself.

**Now keep the same saga, and look at its JSON data.** “We skipped `ArrayPool` for a 16-byte ID. Does that mean *never pool*? No. Does a bigger payload mean *always pool*? Also no.”

Tell the two-step SQL Persistence story:
- In [SqlPersistence #2180](https://github.com/Particular/NServiceBus.Persistence.Sql/pull/2180), an untrimmed static writer pool kept a giant saga's `char[]` alive forever — and `SqlClient` copied the entire array regardless of `Size`, turning a 201-char saga save into **4.2 MB** and OOMs. The immediate fix passed an exact string and capped pooled writers at **32K chars (64 KiB)** to stay off the **Large Object Heap (85,000 B)**.
- In [SqlPersistence #2184](https://github.com/Particular/NServiceBus.Persistence.Sql/pull/2184), switching to **`ArrayPool<char>.Shared`** (`PooledCharTextWriter`) changed the rules because the shared pool trims idle arrays ~60s after a Gen2 GC — so we didn't need the 32K LOH cap for a static cache anymore. Yet pooling *without* a ceiling still OOM'd under a 256 MiB heap limit during a giant save, because every intermediate grown array stayed referenced in the pool. So above **1M chars**, it **stops pooling**, moves to `StringBuilder` in 8,000-char chunks, and clears returned buffers (`clearArray: true`) so saga data never leaks to the next renter:

```csharp
var required = (long)length + count;
if (required > MaxPooledSize) // 1M chars
{
    MoveToOverflow(); // StringBuilder in 8,000-char slices, return pooled buffer
    return;
}

var newBuffer = ArrayPool<char>.Shared.Rent(
    (int)Math.Max(required, Math.Min(buffer.Length * 2L, MaxPooledSize)));
buffer.AsSpan(0, length).CopyTo(newBuffer);
var oldBuffer = buffer;
buffer = newBuffer;
ArrayPool<char>.Shared.Return(oldBuffer, clearArray: true);
```

**Reveal the [#2184 measurements](https://github.com/Particular/NServiceBus.Persistence.Sql/pull/2184)** (.NET 10, end-to-end saga save): at **100K chars**, allocation halved (**999 KB → 495 KB**) and Gen2 collections per 1,000 saves fell from **174 → 52**; at **1M chars**, **8.71 MB → 4.72 MB** and Gen2 collections dropped from **571 → 0**. *(Keep [#2185](https://github.com/Particular/NServiceBus.Persistence.Sql/pull/2185) — pooling `Newtonsoft.Json`'s reader and catching the writer's upstream double-return bug — in the handout.)*

Put the three-tier rule on screen: **tiny local scratch → `stackalloc`; bounded reusable buffers → `ArrayPool<T>.Shared` (with `clearArray` when sensitive); huge/unbounded payloads → chunked growth, stop pooling.** Pooling isn't a blanket rule — *it depends on size, lifetime, and who trims the pool.*

**Bridge → Routing keys:** “Whether we used the stack or a pool, we were guessing or growing a buffer. What if the result has to leave as an immutable heap `string`, yet we already know its exact length before writing a single character?”

## 12–18 · One string, two answers

[In 2017](https://github.com/Particular/NServiceBus.RabbitMQ/commit/0e284d01aa4d73ff3cbc5288503a1a9ff1479844), we wanted the broker to hold a message for **13 seconds**, even if the sending process stopped. RabbitMQ gave us topic exchanges, queue TTLs and dead-lettering, but no built-in producer scheduling on the destination queue. For years, this was how we handled delayed delivery in the NServiceBus RabbitMQ transport without a plugin.

Show the whole key before abbreviating it. The [broker topology](https://docs.particular.net/transports/rabbitmq/delayed-delivery.md) has 28 delay levels (27 through 0) and a final delivery exchange. One bit and one dot per level means **56 characters before the address**.

```text
0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.1.1.0.1.orders
```

Follow the same message on four clicks. Each exchange’s bindings inspect one position in the unchanged routing key. Start at the first `1`, level **3**, skipping 24 leading zeroes. A `1` routes to that level’s queue. Its message TTL expires and RabbitMQ dead-letters the message to the next exchange. A `0` routes straight to the next exchange. Trace **8s → 4s → skip 2s → 1s**, then the delivery exchange matches `orders`. These are configured waits, not an exact delivery guarantee.

“Now you know why we need two answers. What key do we publish with, and which exchange do we publish to?”

Put both outputs above the code and cover the starting level for now. Here is the string builder before [RabbitMQ transport #1411](https://github.com/Particular/NServiceBus.RabbitMQ/pull/1411):

```csharp
var bitArray = new BitArray(new[] { delayInSeconds });
var sb = new StringBuilder();
for (var level = MaxLevel; level >= 0; level--)
{
    sb.Append(bitArray[level] ? "1." : "0.");
}
sb.Append(address);
return sb.ToString();
```

Every level adds two characters and we already know `address.Length`. On modern .NET, `string.Create` hands us a writable `Span<char>` directly over the final string while it is being constructed. Watch the `BitArray` and `StringBuilder` disappear:

```csharp
var length = 2 * (MaxLevel + 1) + address.Length;
return string.Create(length, (delayInSeconds, address), static (span, state) =>
{
    var bits = new BitVector32(state.delayInSeconds);
    var mask = BitVector32.CreateMask();
    var index = 0;
    for (var level = MaxLevel; level >= 0; level--)
    {
        span[index++] = bits[mask << level] ? '1' : '0';
        span[index++] = '.';
    }
    state.address.AsSpan().CopyTo(span[index..]);
});
```

Now uncover the second output. “While we're writing the string, we'll spot the first set bit anyway. We might as well remember which level that was. How hard can that be?”

The original implementation used a **static local function**. It returns `void` and cannot capture the outer `out` parameter. Show the caller’s storage on the left. Follow its pinned address into the third tuple slot.

```csharp
startingDelayLevel = 0;
fixed (int* pinnedStartingDelayLevel = &startingDelayLevel)
{
    var startingDelayLevelPtr = (nint)pinnedStartingDelayLevel;
    return string.Create(length,
        (delayInSeconds, address, startingDelayLevelPtr), Action);
    // static local function Action below
}
```

Keep the caller’s slot visible as we enter `Action`. Put its local on the right. Both are called `startingDelayLevel`. In the [original implementation](https://github.com/Particular/NServiceBus.RabbitMQ/blob/70943294/src/NServiceBus.Transport.RabbitMQ/DelayedDelivery/DelayInfrastructure.cs#L81-L125), the assignment happens on the first set bit inside the loop. Show this excerpt:

```csharp
static void Action(Span<char> span, (int, string, nint) state)
{
    var (delayInSeconds, address, startingDelayLevelPtr) = state;
    var startingDelayLevel = 0;
    startingDelayLevel = level; // first set bit in the loop (excerpt)
    Unsafe.Write(startingDelayLevelPtr.ToPointer(), startingDelayLevel);
}
```

“Thirteen seconds. We found level three. What’s in the caller’s variable?” Pause at **0 | 3**. Highlight `Unsafe.Write` without changing either value. Click again. Only the left slot changes: **3 | 3**.

“Look at what we just did. We’re inside a static local function. We captured nothing. We returned nothing. And we changed an integer in the caller.” The pointer is unchanged. It’s the integer at that address we wrote to.

That only works because `string.Create` executes synchronously before the `fixed` block exits. Every future maintainer now has to verify why smuggling a pointer through an `nint` is safe here.

**Reveal the [#1411 benchmark](https://github.com/Particular/NServiceBus.RabbitMQ/pull/1411).** For delay 10 and `some-address` on .NET 8, mean time fell from **209.60 to 56.13 ns** (**3.7× faster**) and allocation from **800 to 160 B** (**5× less memory**). That measures the whole change against the original builder; it doesn't isolate what the pointer contributed.

“That's a real win — 3.7× faster, 5× less memory. Now let me show you the part of that PR I'd like back.”

Hide the code. Leave **13 → 3** on screen. “If I never asked you for the string, how would you compute the starting level?” Give the room a few seconds. It's the index of the highest set bit.

```csharp
if (delayInSeconds < 0)
{
    delayInSeconds = 0;
}
startingDelayLevel = BitOperations.Log2((uint)delayInSeconds);
```

Check `0`, `1`, and `13`. The callback state shrinks back to `(delayInSeconds, address)`. [#1842](https://github.com/Particular/NServiceBus.RabbitMQ/pull/1842) deleted `fixed`, the `nint` pointer, and `Unsafe.Write`. We keep the `string.Create` win without dragging unsafe code along for the ride (while staying honest that `#1842` wasn't re-benchmarked against `#1411`).

**Take-home rule when an optimization gets awkward:** write down each output and the inputs it actually depends on. Insisting on one pass coupled two independent answers.

“Suppose we delay one order in a hundred. At 10,000 orders a second, how often do we build that key? A hundred times. Saving 640 bytes each time buys us 64 KB/s.”

**Would we build this today?** [RabbitMQ 4.4](https://www.rabbitmq.com/blog/2026/10/20/rabbitmq-4.4-release#delayed-messages) lets a producer specify a future delivery time for a quorum queue. Contrast *wait, then route to orders* with *route to orders now, hold until due*. “We just spent several minutes making this string cheaper. If the destination queue can do the waiting, do we need to build it at all?” This is a broker feature, not an automatic transport change.

**Bridge → ContextBag:** “Now let's look at something we create several times for *every* order.”

## 18–23 · When built-in collections know too little

Every step in NServiceBus carries a `BehaviorContext` — and every `BehaviorContext` *is* a `ContextBag`. One incoming order creates 4 of them; sending or replying creates up to 6 more.

Historically, `ContextBag` stored every entry in a lazily-allocated `Dictionary<string, object>? stash`. That sounds reasonable — until you ask what we actually know about how many entries live in a pipeline context.

Put the traced counts from [ContextBag #7823](https://github.com/Particular/NServiceBus/pull/7823) on screen:
- `TransportReceiveContext`: at most **2** concurrent items (Activity, outbox transaction)
- `IncomingPhysicalMessageContext`: at most **2**
- `InvokeHandlerContext`: **0–2** (saga state)
- Outgoing contexts: **0–1**

“In that trace, no pipeline context held more than two items at once. Yet on the first write, every single one allocated a general-purpose `Dictionary`, its bucket array, and its entry array — built for arbitrary size and `O(1)` hashing.”

Name the broader pattern: **frugal data structures** (like WPF's `FrugalList` or small-buffer optimization). Built-in collections have to serve every workload. When you *know* your common cardinality is tiny, a custom hybrid structure optimizes for the common path and overflows only when needed.

Draw three states: an empty bag, two entries inline, and the ninth entry spilling to the dictionary. Reveal the storage with C# 12's **`[InlineArray]`**:

```csharp
const int InlineArrayLength = 8;

[InlineArray(InlineArrayLength)]
struct SlotArray
{
    Slot _element0;
}

SlotArray slots;
int count;
Dictionary<string, object>? stash;
```

And the branch for adding a new key (after checking existing inline slots):

```csharp
if (count < InlineArrayLength)
{
    slots[count++] = new Slot { Key = key, Value = value };
}
else
{
    (stash ??= [])[key] = value;
}
```

A linear scan over ≤ 8 inline slots is `O(n)` on paper, yet wins in practice on cache locality and zero extra heap allocations — while the `Dictionary` stays as a safety valve for user code that stashes dozens of entries.

**Reveal the variant benchmarks** (Apple M3 Max, .NET 10). Compare the dictionary with the eight-slot design from [#7823](https://github.com/Particular/NServiceBus/pull/7823). Allocations include the benchmark bag.

| Set | Dictionary | InlineArray8 |
| --- | ---: | ---: |
| 4 items | 67.8 ns / 488 B | 12.0 ns / 160 B |
| 8 items | 127.1 ns / 1,016 B | 29.7 ns / 160 B |

“Why eight if we saw two? We left room for user code. That room isn't free.” Each slot holds two references. On a 64-bit runtime that's **128 bytes of inline storage**, even when empty. At 12 items every inline variant spills, and the Set times converge around **150–200 ns**. Measure your own distribution before picking a capacity.

For Get with four items, the manually unrolled four-slot version beat the eight-slot array (**1.3 vs 3.1 ns**). We chose the loop over duplicating checks in every method.

**Change the scale.** “In a separate synthetic stress test we tried four inline slots *plus pooling*. Allocated bytes fell **22%**. How much more work got through? **4.4%**.” Show **136,354 → 142,374 leaves/s**. Keep the experiment label visible: this wasn't a throughput measurement of the eight-slot implementation.

**50-minute bridge → Body ownership:** “Every fix so far — stack, bounded pool, `string.Create`, inline array — worked because we owned the data inside one type or method. What happens when we *don't* own the bytes, and local tricks hit a wall?”

## Optional (60-min) · When two values really do belong together

*(Insert here for a 60-minute talk; in the 50-minute talk, skip straight to Body ownership and let attendees read this in `HANDOUT.md`.)*

“We just shaped a custom struct around how many items a bag holds. Now take a custom struct shaped around *concurrency*: two values that must travel together because another thread cannot see them separately.”

Switch explicitly to [RabbitMQ .NET client #1939](https://github.com/rabbitmq/rabbitmq-dotnet-client/pull/1939). An RPC times out, yet its reply can still arrive later. One timed-out request can match up to two possible reply command IDs. Draw two 32-bit boxes, then draw one 64-bit box around both:

```csharp
[StructLayout(LayoutKind.Explicit)]
private struct LastTimedOutCommandIds
{
    [FieldOffset(0)]
    public ProtocolCommandId First;

    [FieldOffset(sizeof(ProtocolCommandId))]
    public ProtocolCommandId Second;

    [FieldOffset(0)]
    public long RawValue;
}
```

On timeout, publish the pair in one atomic write:

```csharp
var ids = new LastTimedOutCommandIds
{
    First = protocolCommandIds[0],
    Second = protocolCommandIds.Length > 1 ? protocolCommandIds[1] : default
};
Interlocked.Exchange(ref _lastTimedOutCommandIds, ids.RawValue);
```

On receipt, take the pair and clear the slot in one operation:

```csharp
long raw = Interlocked.Exchange(ref _lastTimedOutCommandIds, 0L);
if (raw == 0L)
{
    return false;
}

var ids = new LastTimedOutCommandIds { RawValue = raw };
return commandId == ids.First ||
    (ids.Second != default && commandId == ids.Second);
```

Ask which line makes this atomic. Explicit layout gives us two views of the same 64 bits; `Interlocked.Exchange` provides synchronization. Separate decisions.

Now put the old queue next to the single slot. What happens if timeout A and timeout B both happen before A's reply arrives? The second write overwrites the first. Packing relies on ID width, at most two alternatives, and `0` as a valid sentinel. No amount of struct layout turns a single slot into a queue.

**Review test to demand:** time out A, time out B, then deliver A's reply. Agree on the contract **before** benchmarking. **A faster implementation of a different contract makes for a very convincing benchmark.**

Return briefly to the Monday graph: “We went all the way down to packing two IDs into a single machine word. How many of our 10,000 orders/s even hit the timeout path? Let's look at something every single message pays for — the message body itself.”

## 23–29 · Which copy would you delete?

Show two ordinary reads from the [Azure Service Bus SDK](https://www.planetgeek.ch/2026/05/22/azure-service-bus-earn-the-redesign/). Logging inspects the body, then the handler reads it again.

```csharp
var first = message.Body;
var second = message.Body;
```

The original getter could convert from the AMQP representation twice. The reflex fix is to cache the first result. Now drop this line between the two reads:

```csharp
message.GetRawAmqpMessage().Body = AmqpMessageBody.FromData(
    new[] { new ReadOnlyMemory<byte>(new byte[] { 42 }) });
```

“Would you still return the cached value?” The raw AMQP message is part of the public API. Optimizing the common path cannot silently break an advanced caller.

Now draw the lifetime boundary where the AMQP library reclaims its buffers — just like returning that `ArrayPool` rental from CombGuid. If the app reads `message.Body` after that line, a span or wrapper over reclaimed memory is a bug.
- **On send:** the caller often already hands us a single segment they own. Copying it wastes CPU and memory.
- **On receive:** we *must* secure our own copy before AMQP takes its buffers back.

Every local fix inside the `Body` getter failed for the same reason: **the getter didn't know where the bytes came from or how long they would live.** That is the signal to stop micro-optimizing and redesign the type.

Reveal the three factories one at a time, highlighting how the names encode ownership:

```csharp
public static MessageBody FromReadOnlyMemorySegment(ReadOnlyMemory<byte> segment)
    => new NonCopyingSingleSegmentMessageBody(segment);

public static MessageBody FromReadOnlyMemorySegments(
    IEnumerable<ReadOnlyMemory<byte>> segments)
    => segments is MessageBody body
        ? body
        : new CopyingOnConversionMessageBody(segments);

public static MessageBody FromDataSegments(IEnumerable<Data> segments)
    => new EagerCopyingMessageBody(segments);
```

Now each path does only the work its lifetime requires: zero copy for a single caller-owned segment, deferred flattening when caller-owned segments arrive in pieces, eager copy before buffer release on receive.

**Measure the copy we still have to keep.** In [Azure SDK #31214](https://github.com/Azure/azure-sdk-for-net/pull/31214), a follow-up sized the destination buffer up front for bounded messages instead of growing on the fly. In the .NET 6 benchmark:
- **16 segments:** allocation fell from **2,512 to 1,320 B** (nearly half)
- **4 segments:** **496 to 456 B**

Same optimization, very different payoff depending on your payload shape — and note these numbers measure that follow-up, not the full redesign's zero-copy win on single-segment sends. Unlike 16-byte IDs, cutting body copies on every message *does* move a real service's CPU bar.

**Review question to take home:** *“If I remove this copy, who has to keep the original alive, and for how long?”*

**Act I → Act II pivot:** “Encoding data ownership in types let us stop doing redundant work on every message. Now let's make the exact same move for *execution* — and finally pay off that `330×` from the opening.”

## 29–37 · What happened to the 330×?

Return to the Monday graph and draw the chain of behaviors every successful order passes through: **logging → validation → order handler**. Keep this diagram on screen into the next chapter.

Trace one `next()` call down the chain and back up. Trace the next order. The payload changes; the wiring stays identical.

“Years ago, we solved this the standard way: figure out the call chain once at startup and compile it.” Show the [old builder](https://github.com/Particular/NServiceBus/pull/7631), pointing at the last line:

```csharp
Expression body = Expression.Call(
    getBehaviorCallExpression, methodInfo,
    outerContextParam, Expression.Constant(previous));
var lambdaExpression = Expression.Lambda(body, outerContextParam);
return lambdaExpression.CompileFast();
```

Now bring in the second scenario — **Act II's graph**: take the exact same order handler and deploy it in a serverless function. It's been quiet all night; we scaled to zero. Draw the first order arriving, the gap until it completes, and the second order on the warm instance.

“Moving work to startup was a great deal on Friday's long-running worker. On a cold instance — or during a traffic burst spinning up new instances — startup sits right inside somebody's first order.”

Tell the [nerd-sniping story](https://particular.net/blog/pipeline-prewired-invokers). What actually sent us back to this code wasn't a microbenchmark — it was a request to support **trimming and Native AOT**. Put two questions beside `CompileFast()`:
- **Trimming:** Can the publisher see which methods to keep when we look them up via reflection at runtime?
- **Native AOT:** When the app is compiled ahead of time, there is no JIT on the worker to compile that expression tree.

We still need users to configure their pipeline at startup (*logging before validation? disable one in prod?*). What we *already know* when each behavior is authored are its input and output types. Why emit code at startup to make a typed call we can write in C# today?

Walk the diagram right-to-left, handing each behavior its successor. Reveal the [backwards walk](https://github.com/Particular/NServiceBus/pull/7636):

```csharp
InvokerNode? next = null;
for (var i = behaviors.Length - 1; i >= 0; i--)
{
    next = behaviors[i].CreateInvokerNode(next);
}
return next!.Invoke;
```

Every behavior already implements `IBehavior<TInContext, TOutContext>`. Default interface members (C# 8+) let us put the wiring right on the interface without forcing every behavior author to implement boilerplate:

```csharp
InvokerNode IBehavior.CreateInvokerNode(InvokerNode? next)
{
    Func<TOutContext, Task> nextFunc = next is null
        ? CompletedNextCache<TOutContext>.Next
        : next.Invoke;
    return new InvokerNode<TInContext, TOutContext>(this, nextFunc);
}
```

At the tail of the chain, `CompletedNextCache<TOutContext>` reuses a single cached delegate per context type. On every order, invoking a node is just a direct typed call:

```csharp
public override Task Invoke(IBehaviorContext context)
    => behavior.Invoke((TInContext)context, next);
```

**Pay off the opening.** Reveal the [original #7631 benchmark](https://github.com/Particular/NServiceBus/pull/7631) at depth 10, one row at a time:

| Depth 10 | Expression trees | Prewired |
| --- | ---: | ---: |
| Pipeline warmup | 672.160 µs | 2.021 µs |
| Successful invocation | 28.01 ns | 20.94 ns |

Celebrate what happened here — this is a rare **triple win**:
1. **330× faster warmup** (672 µs → 2 µs) — and we deleted a runtime code-generation dependency.
2. **25–29% faster on every single invocation** across tested depths, with zero measured allocations in either version.
3. **Unblocks trimming and Native AOT** for the pipeline path.

Now keep both feet on the ground:
- Against a 1-second cold start, 0.67 ms is just one slice (provisioning, host init, and connections are still outside this benchmark).
- Against Monday's queue, even if pipeline machinery were 5% of per-order CPU and we made it *free*, `9,000 ÷ 0.95 ≈ 9,474 orders/s`. Always calculate the ceiling before spending a week on one slice.

Keep the pipeline diagram up. Erase the label on the rightmost box (`order handler`) and replace it with `?`.

“I cheated. I handed you `OrderCreatedHandler`. When the endpoint starts up, how did it know which class belonged in that box?”

## 37–44 · How much of startup could we write by hand?

Put the handler back on screen and highlight the declaration:

```csharp
public class OrderCreatedHandler : IHandleMessages<OrderCreated>
{
    public Task Handle(OrderCreated message, IMessageHandlerContext context)
        => Task.CompletedTask;
}
```

“You just read two names off the screen: `OrderCreatedHandler` and `OrderCreated`. Now imagine making every fresh worker rediscover those two names by scanning every assembly at startup.”

Keep the class visible above this simplified sketch of startup scanning (pseudocode, omitting filtering and error handling). Trace one match in ~20 seconds:

```csharp
foreach (var assembly in assemblies)
foreach (var handler in assembly.GetTypes())
{
    foreach (var contract in handler.GetInterfaces())
    {
        if (!contract.IsGenericType ||
            contract.GetGenericTypeDefinition() != typeof(IHandleMessages<>))
            continue;

        var message = contract.GetGenericArguments()[0];
        Register(handler, message);
    }
}
```

Circle `assembly.GetTypes()`. Two problems on a trimmed / Native AOT function:
1. A runtime scan doesn't tell the trimmer which handlers to preserve — if the handler gets trimmed, how fast is the first order now?
2. Even if you preserve them, every cold instance repeats the scan for a handler set that shipped with the binary.

Walk the room through four progressive steps:

**Step 1 — Tell the library *who*.** Show the [explicit API](https://github.com/Particular/NServiceBus/pull/7439):

```csharp
configuration.AddHandler<OrderCreatedHandler>();
```

Cross out the two outer loops. Leave `GetInterfaces()` highlighted: we told the library *who*, not *what they handle*.

**Step 2 — Write the boring registration by hand.** Inside the library, for a simple message with no base types, the registration is just two lines (internal calls, not a proposed public API):

```csharp
messageHandlerRegistry
    .AddMessageHandlerForMessage<OrderCreatedHandler, OrderCreated>();
messageMetadataRegistry
    .RegisterMessageTypeWithHierarchy(typeof(OrderCreated), []);
```

“For one handler, I'd stop right here. Don't build a source generator for two lines. Now add a second `IHandleMessages<T>` to the class, or give `OrderCreated` a base type. Who keeps the registration in sync?”

**Step 3 — Let the compiler write the boring code.** Mark the handler with `[Handler]`. The generator emits a [direct method](https://github.com/Particular/NServiceBus/blob/1cc8b5468fad92127a29fa1277a8814cde1e9652/src/NServiceBus.Core.Analyzer.Tests.Roslyn5/ApprovalFiles/AddHandlerGeneratorTests.BasicHandlers.approved.txt) whose body is those exact two lines:

```csharp
configuration.Handlers.SalesAssembly.Orders.AddOrderCreatedHandler();
```

Cross out `GetInterfaces()`. Discovery is gone from startup and every type reference is now statically visible to the trimmer.

**Step 4 — Keep the original call shape (optional tradeoff: interceptors).** “We already solved discovery. So why show an interceptor?” Put `configuration.AddHandler<OrderCreatedHandler>()` beside the generated call. If you want callers to keep writing the familiar generic call and still hit the generated registration, an [interceptor](https://github.com/Particular/NServiceBus/blob/1cc8b5468fad92127a29fa1277a8814cde1e9652/src/NServiceBus.Core.Analyzer.Tests.Roslyn5/ApprovalFiles/AddHandlerInterceptorTests.BasicHandlers.approved.txt) redirects that exact call site at compile time *(adapted to our example, location payload omitted; note the C# 14 `extension(...)` block keeping the receiver syntax)*:

```csharp
extension (EndpointConfiguration endpointConfiguration)
{
    [InterceptsLocation(1, "…")]
    public void AddHandler_OrderCreatedHandler()
    {
        messageHandlerRegistry
            .AddMessageHandlerForMessage<OrderCreatedHandler, OrderCreated>();
        messageMetadataRegistry
            .RegisterMessageTypeWithHierarchy(typeof(OrderCreated), []);
    }
}
```

Name the tradeoff plainly: familiar call site for the caller, one more indirection when stepping through execution in a debugger. *(Evidence note for slides: mark startup timing comparison as pending / qualitative until measured in-repo under identical publish settings — verify the published trimmed/AOT app actually handles the message, and never credit the generator for a change in hosting or publish mode.)*

**Test the boundary:** “A customer drops a plugin DLL into a folder after we published the app. Which part of this still works?” A generator can't register a type the host build never saw. On a JIT host that supports dynamic loading, keep runtime discovery or let the plugin register itself. Native AOT cannot load a new managed assembly after publication.

**Decision rule for your own project:** write the desired output for two real types and underline what varies. Predictable from source + worth maintaining? Generate it. Driven by deployment config? Wire at startup like the pipeline. Only two registrations? Ship the hand-written lines.

## 44–50 · Are we catching up?

Bring back the Monday morning graph. Beside it, put three real library measurements from the talk:
- **104 B saved** per CombGuid (`0 B` allocated)
- **640 B saved, 3.7× faster** per delayed routing key
- **670 µs saved** per pipeline warmup, **25–29% faster** per invocation

“Which of these happens on every order? Which only on delayed messages? Which once at startup? So how many orders a second can our service process now?”

We still only know **9,000** — library microbenchmarks aren't a service load test. Flip the question around:

“We've been falling behind for ten minutes. **600,000 orders** are waiting. The business wants the queue empty in the next ten minutes. What throughput do we need in the load test?”

Wait for the room to do the math: **11,000 completed orders/s** while 10,000 keep arriving. That is our acceptance criterion.

“Same hardware, same order mix, CPU still the limit. How much CPU per order do we need to cut?” `1 − 9,000 ÷ 11,000` → we need to save **about 18.2% of CPU time per order**.

Now draw the CPU budget of one order as a **100-unit bar** — this is where the whole talk compounds:
- No single PR had to find 18.2% on its own.
- Cut **6 units** in the SDK (stop copying the body), **5 units** in the transport (known-length writes, fewer temp buffers), and **8 units** in dispatch (inline context bags and prewired invokers).
- Now we're at **81 units** — past the 18.2% target and worth putting under a real load test (where the database or broker may now become the new limit). *(Be explicit: 6/5/8 are illustrative layer savings, not percentages from those PRs.)*

Leave three closing questions on screen:
1. **Can this change close the gap?** Calculate the ceiling first (a 5% slice can't deliver 18.2% even at zero cost).
2. **What do we already know — and when?** Size before writing, common cardinality before reaching for a dictionary, owner before copying, call shape before startup, handler pairs at compile time. Leave deployment choices to the running app.
3. **What would actually justify re-platforming?** A profile proving a runtime ceiling *after* fixing ownership and design, plus a prototype on the target stack meeting the same contract and latency target — including operational cost.

Draw a **dashed projection** at 11,000 completions/s. Label it **load-test target**. At that rate the backlog reaches zero in ten minutes. Leave the measured service result open.

Return to the cold-start timeline. “We know how much faster we built the pipeline. We removed the need to generate code at startup. Did the first order finish sooner? We'd have to time it from a cold start through a successful handler call.”

“And if someone on Monday still suggests rewriting the worker in Rust, ask them to sketch the new version. If it copies the message body once instead of three times, I'd really like to try that idea in C# first.”

---

## Visual / Diagram Inventory (for slide authoring)

Seven recurring visuals carry the narrative so the deck doesn't become a wall of code cards (build as clean inline SVGs in `#16283b` / `#3c6d9d` / `#ffa94d` matching `DESIGN.md`):

1. **Queue graph** (Opening → Close): 10k arriving vs 9k completing (growing backlog), then a dashed 11k completion target at the close. Show backlog separately falling from 600k to zero over ten minutes in that projection.
2. **CPU-between-I/O timeline** (Opening): 3 interleaved orders filling the gaps between I/O waits on the same core.
3. **Full 28-bit key → exchange/TTL queue trace → RabbitMQ 4.4 comparison** (Routing keys): `13 = 8 + 4 + 1` → `…1.1.0.1.orders`, starting level `3`.
4. **Frugal inline-to-overflow diagram** (`ContextBag`): 0 entries, 2 entries inside `[InlineArray(8)]`, 9th entry spilling into `Dictionary? stash`.
5. **AMQP buffer lifetime line** (Body ownership): receive buffer → release boundary → app reading `message.Body`, contrasting single-segment send vs receive copy.
6. **Cold-start timeline + Pipeline chain** (Prewired pipeline → Source gen): first order paying startup vs warm order; `logging → validation → order handler` evolving to `logging → validation → ?`.
7. **100-unit per-order CPU budget bar** (Close): `100 → 100 - 6 - 5 - 8 = 81` against the 81.8-unit (18.2% savings) target line.

---

## Rehearsal notes

- **50 minutes (primary):** Speak Frame → Act I (Scratch space & bounded pooling, Routing keys, Custom frugal structures, Body ownership) → Act II (Prewired pipeline, Source generation) → Payoff. Rejoin Act II at minute **29** with 21 minutes left. Protect the hand-written registration step and the 6-minute close.
- **60 minutes:** Insert **Optional · Atomic layout** between `ContextBag` and Body ownership. Rejoin Act II at minute **36**.
- **If running late:** skip the SQL writer growth code, show only `fixed` and `Unsafe.Write` for the pointer callback, or explain the interceptor tradeoff without expanding its body. Keep the stress-test comparison and the closing calculation.
- **Routing key history:** keep [#1617](https://github.com/Particular/NServiceBus.RabbitMQ/pull/1617) handy — an intermediate PR that replaced `BitVector32` with `((delayInSeconds >> level) & 1) != 0` before `#1842` removed the pointer.
- **Pre-publish checklist:** Verify the two `planetgeek.ch/2026/...` URLs before publishing slides/handout; if measuring cold start, time the first completed order under identical publish settings. Otherwise keep that outcome qualitative.

---

## Bonus material (also in `HANDOUT.md`)

### Backup · Deterministic IDs across redelivery (`UUIDv8`)

In the [Azure Service Bus transport](https://github.com/Particular/NServiceBus.Transport.AzureServiceBus/pull/1368), a message can arrive without a native ID or NServiceBus ID header. If the broker redelivers it, `Guid.CreateVersion7(message.EnqueuedTime)` still generates fresh random bits — breaking deduplication.

[GuidHelper.CreateVersion8](https://github.com/Particular/NServiceBus.Transport.AzureServiceBus/blob/master/src/Transport/GuidHelper.cs) maps the broker's stable `EnqueuedTime` and `SequenceNumber` into 16 stack-allocated bytes (overwriting the UUIDv8 version and variant bits) and constructs the `Guid` with .NET 8's big-endian span constructor — deterministic across redeliveries, zero scratch array on the heap (without claiming a collision-free encoding of two full 64-bit integers):

```csharp
public static Guid CreateVersion8(DateTimeOffset timestamp, long sequenceNumber)
{
    Span<byte> guidBytes = stackalloc byte[16];
    BinaryPrimitives.WriteInt64BigEndian(guidBytes, timestamp.ToUnixTimeMilliseconds());
    BinaryPrimitives.WriteInt64BigEndian(guidBytes[8..], sequenceNumber);
    guidBytes[6] = (byte)(0x80 | (guidBytes[6] & 0xF));
    guidBytes[8] = (byte)(0x80 | (guidBytes[8] & 0x3F));
    return new Guid(guidBytes, bigEndian: true);
}
```

---

## AddHandler research trail (speaker notes only)

- [#7431](https://github.com/Particular/NServiceBus/pull/7431) is generator **testing infrastructure**. [#7439](https://github.com/Particular/NServiceBus/pull/7439) is the starting point for the story: the explicit API and `AddHandlerInterceptor` arrived together.
- [#7491](https://github.com/Particular/NServiceBus/pull/7491) enabled interceptors for consumers, [#7492](https://github.com/Particular/NServiceBus/pull/7492) made `AddHandler` an extension method and [#7498](https://github.com/Particular/NServiceBus/pull/7498) adapted the interceptor. [#7500](https://github.com/Particular/NServiceBus/pull/7500) added the saga counterpart.
- [#7557](https://github.com/Particular/NServiceBus/pull/7557) narrowed scanning to marked methods/classes and preregistered message metadata. [#7575](https://github.com/Particular/NServiceBus/pull/7575) removed the generators before the major release. Don't infer a reason beyond the evidence or present every merged step as a shipped API.
- [#7597](https://github.com/Particular/NServiceBus/pull/7597) brought back interception alongside attribute-driven generated registration methods. Compare the [interceptor emitter](https://github.com/Particular/NServiceBus/blob/1cc8b5468fad92127a29fa1277a8814cde1e9652/src/NServiceBus.Core.Analyzer/Handlers/AddHandlerInterceptor.Emitter.cs) and the [registration generator](https://github.com/Particular/NServiceBus/blob/1cc8b5468fad92127a29fa1277a8814cde1e9652/src/NServiceBus.Core.Analyzer/AddHandlerAndSagasRegistrationGenerator.Emitter.cs). For the talk, show their output rather than the emitters.
