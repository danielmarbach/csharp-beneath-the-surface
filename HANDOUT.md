# C# Beneath the Surface — Companion Handout

Standalone reference for **C# Beneath the Surface: Pushing Performance Beyond the Usual Limits** by Daniel Marbach.

- **50 minutes:** [Slides](https://danielmarbach.github.io/csharp-beneath-the-surface/) · [PDF](slides.pdf)
- **60 minutes:** [Slides with atomic layout](https://danielmarbach.github.io/csharp-beneath-the-surface/?minutes=60) · [PDF](slides-60.pdf)

---

## The Mental Model

Before touching any low-level C# feature, fix two things:

1. **Name the metric you need to move** (keep hardware and workload mix fixed):
   - **Sustained throughput at your latency target** (hot path — work paid on every message/request)
   - **Time to first completed unit of work** (cold path — startup, JIT/codegen, assembly scanning)
2. **Check the ceiling before you optimize.** Look at:
   **CPU cost per call × calls per unit of work × throughput**
   If a slice accounts for 5% of per-order CPU, even making it *free* raises 9,000 orders/s to at most `9,000 ÷ 0.95 ≈ 9,474 orders/s`. Fix I/O (redundant DB round trips, unbatched sends) first; optimize CPU only once profiling shows workers are CPU-bound.

Across every example in this talk, the guiding question is the same:

> **What do we already know, and what work can we stop doing because we know it?**

| What we already know | Technique | Watch out for |
| --- | --- | --- |
| Fixed, small size that never leaves the method | `stackalloc` + `Span<T>` + `BinaryPrimitives` | Stack overflow on large or unbounded sizes; multi-targeting `.NET Framework` needs `MemoryMarshal` fallback |
| Bounded reusable buffer with a clear return boundary | `ArrayPool<T>.Shared` (with an upper cap + overflow) | Rentals may be larger and stale (`clearArray: true` for sensitive data); untrimmed custom pools can retain large arrays for the lifetime of the process, while unbounded pooling can OOM during growth |
| Exact output length of an immutable `string` | `string.Create` + `static` state lambda | Do not smuggle pointers (`fixed`/`Unsafe.Write`) across the callback to compute an unrelated output |
| Common collection cardinality is tiny (e.g. 0–2 items) | Custom frugal structure (`[InlineArray(N)]` + `Dictionary` overflow) | Every instance pays for `N` inline slots even when empty; measure real item-count distributions before picking `N` |
| Who owns incoming bytes and when buffers are reclaimed | Encode ownership in distinct types/factories | Local caching inside a getter breaks if callers can mutate raw underlying representations |
| Typed call shape of each stage at authoring time | Prewired generic nodes + Default Interface Members | Leaves ordering configurable at startup while removing runtime `Expression.Compile` / JIT dependency |
| Handler-to-message pairs at build time | Roslyn source generator (+ optional interceptor) | Breaks dynamic runtime plugins unless you keep a runtime registration path |

---

## Act I · Hot Path (Work Paid Per Message)

### 1. Scratch Space & Bounded Pooling (`CombGuid` + SQL Saga Serialization)

**Part A — Fixed local scratch (`CombGuid`):**
- **PR:** [Particular/NServiceBus#6236](https://github.com/Particular/NServiceBus/pull/6236)
- **Why CombGuid?** Workers can generate saga IDs independently. [NServiceBus](https://github.com/Particular/NServiceBus/blob/master/src/NServiceBus.Core/IdGeneration/CombGuid.cs#L9-L13) credits [NHibernate’s GuidCombGenerator](https://github.com/nhibernate/nhibernate-core/blob/4.0.4.GA/src/NHibernate/Id/GuidCombGenerator.cs), which credits Jimmy Nilsson’s COMB strategy. CombGuid keeps random bytes and puts a timestamp where SQL Server gives it sorting priority. Recent inserts tend to cluster, but IDs within a time bucket need not sort in creation order.
- **Does that make the index faster?** Random inserts can spread concurrent writers across pages and use available space without splitting a page. Concentrating inserts can improve locality but create a hot spot. Test your insert concurrency, row growth, page density and maintenance strategy. The benchmark below measures ID generation only.
- **Further listening:** Jeff Moden, [“Black Arts” Index Maintenance #1 – GUIDs v.s. Fragmentation](https://www.youtube.com/watch?v=jx-FuNp4fOA). Jump to [47:33 for concurrent writers](https://www.youtube.com/watch?v=jx-FuNp4fOA&t=2853s), [50:00 for free space and page splits](https://www.youtube.com/watch?v=jx-FuNp4fOA&t=3000s) or [2:12:42 for choosing a clustered index](https://www.youtube.com/watch?v=jx-FuNp4fOA&t=7962s). He discusses SQL Server indexing tradeoffs, not a benchmark of NServiceBus CombGuid.
- **Problem:** The original implementation allocated three temporary byte arrays (`Guid.ToByteArray()` + two `BitConverter.GetBytes()` arrays reversed in place) — 104 B per ID.
- **What we knew:** The GUID needs 16 bytes of scratch space that never escape the method.
- **Worked example:** At `2027-03-11 09:00:00 UTC`, the day count since 1900-01-01 is 46,455 (`00 00 B5 77`). Keep the low two bytes. Truncating `32,400,000 / 3.333333` gives 9,720,000 (`00 94 50 C0`). Both implementations replace the final six bytes identically:

```text
Input      b9d0183c-9cc1-4eae-96b4-f058410ea2a2
Original   b9d0183c-9cc1-4eae-96b4-b577009450c0
Optimized  b9d0183c-9cc1-4eae-96b4-b577009450c0
```

- **Fix:** Multi-target directly instead of hiding behind `.NET Standard`, allocate scratch space on the stack, write big-endian bytes with `BinaryPrimitives`, and preserve the exact trailing-byte layout SQL Server sorts on:

```csharp
Span<byte> guidArray = stackalloc byte[16];
#if NETCOREAPP
if (!newGuid.TryWriteBytes(guidArray))
#else
if (!MemoryMarshal.TryWrite(guidArray, ref newGuid))
#endif
{
    guidArray = newGuid.ToByteArray();
}

Span<byte> daysArray = stackalloc byte[sizeof(int)];
BinaryPrimitives.WriteInt32BigEndian(daysArray, days.Days);
daysArray.Slice(daysArray.Length - 2).CopyTo(guidArray.Slice(10, 2));
```

- **Measured result (`#6236`):**
  - `.NET 6`: **129.5 → 103.6 ns**, **104 B → 0 B** allocated
  - `.NET Framework 4.8`: **227.6 → 177.6 ns**, **104 B → 0 B** allocated
- **Note on newer ID formats:** ULID and `Guid.CreateVersion7()` (.NET 9+) are great for greenfield schemes, not drop-in replacements when existing database sort order depends on trailing GUID bytes.

**Part B — When to pool, and when to stop pooling (SQL Persistence Saga JSON):**
- **PRs:** [Particular/NServiceBus.Persistence.Sql#2180](https://github.com/Particular/NServiceBus.Persistence.Sql/pull/2180) · [#2184](https://github.com/Particular/NServiceBus.Persistence.Sql/pull/2184) · [#2185](https://github.com/Particular/NServiceBus.Persistence.Sql/pull/2185)
- **Why “always pool” fails:**
  1. **Untrimmed custom pools & LOH (`#2180`):** A static `ConcurrentStack` pooled saga `char[]` buffers for the lifetime of the process. After one giant saga, passing the oversized buffer to `SqlClient` caused `SqlClient` to copy the entire array regardless of `Size` (4.2 MB allocated for a 201-char saga → `OutOfMemoryException`). The immediate fix passed an exact-length string and dropped writers above **32K chars (64 KiB)** to keep pooled arrays off the **Large Object Heap (85,000 B)**.
  2. **`ArrayPool<char>.Shared` with a ceiling (`#2184`):** Replacing the custom static stack with `ArrayPool<char>.Shared` (`PooledCharTextWriter`) meant idle arrays are trimmed ~60s after a Gen2 GC — lifting the 32K static-cache LOH limit. Still, pooling *without* an upper bound held every intermediate grown buffer in the pool during a giant save and OOM'd under a 256 MiB heap limit (and huge contiguous working buffers failed under Server GC). Above **1M chars**, `PooledCharTextWriter` **stops pooling**, switches to `StringBuilder` in 8,000-char slices, and returns buffers with `clearArray: true` so saga data doesn't linger for the next renter:

```csharp
var required = (long)length + count;
if (required > MaxPooledSize) // 1M chars
{
    MoveToOverflow(); // StringBuilder in 8,000-char slices + return pooled buffer
    return;
}

var newBuffer = ArrayPool<char>.Shared.Rent(
    (int)Math.Max(required, Math.Min(buffer.Length * 2L, MaxPooledSize)));
buffer.AsSpan(0, length).CopyTo(newBuffer);
var oldBuffer = buffer;
buffer = newBuffer;
ArrayPool<char>.Shared.Return(oldBuffer, clearArray: true);
```

- **Measured result (`#2184`, .NET 10, end-to-end saga save):**
  - **100K chars:** **999 KB → 495 KB** allocated; Gen2 / 1,000 saves **174 → 52**
  - **1M chars:** **8.71 MB → 4.72 MB** allocated; Gen2 / 1,000 saves **571 → 0**
  - **Retained memory** 200s after 200 concurrent 30K saves: **51.7 MB → 25.9 MB** (trimmed within 70s)
  - **Bonus gotcha (`#2185`):** Pooling `Newtonsoft.Json`'s `JsonTextReader` via `IArrayPool<char>` cut large-string saga loads by **60–85%** — while review caught an upstream bug in `JsonTextWriter` (`JamesNK/Newtonsoft.Json#3148`) that returned the old array *before* renting the larger one, risking a double-return to the shared pool if the rent threw.
- **Buffer sizing rule of thumb (“it depends”):**
  - Tiny synchronous scratch that never escapes → **`stackalloc`**
  - Bounded reusable buffer with a clean return path → **`ArrayPool<T>.Shared`** (`clearArray: true` for sensitive data)
  - Huge or unbounded growth → **stop pooling**, grow in fixed-size chunks (e.g. `StringBuilder` slices)

---

### 2. Known-Length Immutable Strings & Deleting Clever Code (RabbitMQ Routing Keys)

- **PRs:** [Particular/NServiceBus.RabbitMQ#1411](https://github.com/Particular/NServiceBus.RabbitMQ/pull/1411) (optimization), [#1617](https://github.com/Particular/NServiceBus.RabbitMQ/pull/1617) (bit-shift cleanup), [#1842](https://github.com/Particular/NServiceBus.RabbitMQ/pull/1842) (pointer removal)
[In 2017](https://github.com/Particular/NServiceBus.RabbitMQ/commit/0e284d01aa4d73ff3cbc5288503a1a9ff1479844), the NServiceBus RabbitMQ transport added a [broker-side delay topology](https://docs.particular.net/transports/rabbitmq/delayed-delivery.md) using ordinary RabbitMQ features. Each of 28 levels pairs a topic exchange with a queue whose message time-to-live (TTL) is 2ⁿ seconds. That covers up to 268,435,455 seconds (about 8.5 years) without a scheduling plugin.

For 13 seconds, the **full key** has 24 leading zeroes, four low bits and the address:

```text
0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.1.1.0.1.orders
```

Publish to level 3, the highest set bit. Each exchange’s wildcard bindings match its own bit. A `1` sends the message to that level’s queue; on expiry RabbitMQ dead-letters it to the next exchange. A `0` bypasses the queue. The key stays intact: **8s → 4s → skip 2s → 1s**. The final delivery exchange uses the `orders` suffix to route the message.

**Would you still need this key?** [RabbitMQ 4.4](https://www.rabbitmq.com/blog/2026/10/20/rabbitmq-4.4-release#delayed-messages) added producer-scheduled delivery for quorum queues. With `x-opt-delivery-time` (absolute Unix time in milliseconds), routing happens immediately and the destination queue holds the message until it’s due. Check transport support and routing requirements before replacing the older topology. A broker upgrade alone does not rewrite the sender.

- **Problem:** Building a delayed-delivery routing key (e.g. `13s` → `…1.1.0.1.orders`) allocated a `BitArray` and a `StringBuilder`, and also needed an `out int startingDelayLevel` (`3`).
- **What we knew:** Every level writes 2 chars (`'1'`/`'0'` + `'.'`), so the exact string length is `2 * (MaxLevel + 1) + address.Length`. `string.Create` lets us write directly into the final string's `Span<char>`:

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

- **Measured result (`#1411`, delay `10`, `some-address`, .NET 8):**
  - **209.60 → 56.13 ns** (**3.7× faster**)
  - **800 B → 160 B** allocated (**5× less memory**)
- **Two variables, one name:** The [static local function in #1411](https://github.com/Particular/NServiceBus.RabbitMQ/blob/70943294/src/NServiceBus.Transport.RabbitMQ/DelayedDelivery/DelayInfrastructure.cs#L81-L125) declared its own `startingDelayLevel`. For 13 seconds, the local became **3** while the caller’s `out` variable was still **0**. The callback captured nothing and returned `void`. How could it change the caller’s variable?
- **Follow the address:** The outer method passed the pinned address as an `nint` in the state tuple. `Unsafe.Write` wrote **3** to that address. The pointer stayed the same; the caller’s integer changed. This relied on `string.Create` invoking the callback synchronously inside `fixed`.
- **The mistake we undid:** The starting level never depended on the string. It’s the index of the highest set bit:

```csharp
if (delayInSeconds < 0)
{
    delayInSeconds = 0;
}
startingDelayLevel = BitOperations.Log2((uint)delayInSeconds);
```

- **Review question:** *When an optimization gets awkward, write down each output and the inputs it actually depends on. Are you coupling two independent calculations just to stay in one loop?*

---

### 3. Custom Frugal Structures for the Common Path (`ContextBag`)

- **PR:** [Particular/NServiceBus#7823](https://github.com/Particular/NServiceBus/pull/7823)
- **Problem:** Every `BehaviorContext` in the NServiceBus pipeline *is* a `ContextBag` (4 on the incoming path, up to 6 more on the outgoing path). Each bag lazily allocated a general-purpose `Dictionary<string, object>` + bucket/entry arrays on its first write — even though tracing every pipeline context showed **0–2 concurrent entries** in practice.
- **What we knew:** Built-in collections optimize for arbitrary sizes. Like WPF's `FrugalList`, when you know the common path is tiny, a custom hybrid structure using C# 12's `[InlineArray]` avoids dictionary allocations for the common case and overflows to a `Dictionary` only on rare large bags:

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

// Adding a new key (after checking existing inline slots):
if (count < InlineArrayLength)
{
    slots[count++] = new Slot { Key = key, Value = value };
}
else
{
    (stash ??= [])[key] = value;
}
```

**Variant benchmarks** (BenchmarkDotNet, Apple M3 Max, .NET 10). Allocations include the benchmark bag. The 10.8 ns / 96 B result for four items belongs to the **four-slot** variant, not the eight-slot design in [#7823](https://github.com/Particular/NServiceBus/pull/7823).

| Set | Dictionary | InlineArray4 | InlineArray8 |
| --- | ---: | ---: | ---: |
| 4 items | 67.8 ns / 488 B | 10.8 ns / 96 B | 12.0 ns / 160 B |
| 8 items | 127.1 ns / 1,016 B | — | 29.7 ns / 160 B |

- **Capacity:** The traced pipeline contexts held at most two items. Eight slots leave room for user code, but eight key/value pairs occupy **128 bytes of inline storage** on a 64-bit runtime, even when empty. At 12 items all inline variants spill to the dictionary and Set times converge around **150–200 ns**.
- **Maintenance:** For Get with four items, manually unrolled slots took **1.3 ns**, versus **2.9 ns** for InlineArray4 and **3.1 ns** for InlineArray8. We kept the loop rather than duplicate the checks across methods.
- **Throughput:** In a separate synthetic stress test, **four inline slots plus pooling** reduced allocated bytes by **22%** (13.53 → 10.56 GB) and increased throughput by **4.4%** (136,354 → 142,374 leaves/s). That experiment doesn't establish the throughput gain of InlineArray8.
- **Review question:** *Does this hot type really need a general-purpose collection's worst-case guarantees, or do we know its common cardinality well enough to optimize inline and overflow only on the rare path?*

---

### 4. Earning a Redesign Through Ownership (Azure Service Bus `MessageBody`)

- **Article & PR:** [Azure Service Bus: Earn the Redesign](https://www.planetgeek.ch/2026/05/22/azure-service-bus-earn-the-redesign/) · [Azure/azure-sdk-for-net#31214](https://github.com/Azure/azure-sdk-for-net/pull/31214)
- **Problem:** Reading `message.Body` twice could convert from the underlying AMQP representation twice. Naive caching in the getter broke callers mutating `message.GetRawAmqpMessage().Body`, while exposing zero-copy views over received AMQP buffers broke once the AMQP library reclaimed those buffers.
- **Why local fixes failed:** The `Body` getter did not know *where* the bytes came from or *who* kept them alive.
- **Redesign:** Make ownership explicit at creation time via distinct factories:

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

- **Measured follow-up (`#31214`, pre-sizing destination buffers for bounded multi-segment copies on .NET 6):**
  - **16 segments:** **2,512 → 1,320 B** allocated
  - **4 segments:** **496 → 456 B** allocated
  - *(Measures the follow-up pre-sizing change; single-segment sends avoid copying altogether.)*
- **Review question:** *If I remove this copy, who has to keep the original buffer alive, and for how long?*

---

## Act II · Cold Path (Startup, Trimming, Native AOT & Compile Time)

### 5. Replacing Runtime Codegen with Prewired Generic Invokers

- **Article & PRs:** [Pipeline Prewired Invokers](https://particular.net/blog/pipeline-prewired-invokers) · [Particular/NServiceBus#7631](https://github.com/Particular/NServiceBus/pull/7631) · [#7636](https://github.com/Particular/NServiceBus/pull/7636)
- **Problem:** Building the behavior chain (`logging → validation → handler`) compiled expression trees at endpoint startup (`CompileFast()`). That added cold-start overhead on serverless/burst instances and blocked trimming and Native AOT (no JIT available at runtime).
- **What we knew:** Endpoint configuration chooses *order* at startup, but each `IBehavior<TInContext, TOutContext>` already knows its input and output types at compile time.
- **Fix:** Walk the configured behaviors backwards and let a Default Interface Member create a strongly-typed `InvokerNode`:

```csharp
InvokerNode? next = null;
for (var i = behaviors.Length - 1; i >= 0; i--)
{
    next = behaviors[i].CreateInvokerNode(next);
}
return next!.Invoke;
```

```csharp
// Inside IBehavior<TInContext, TOutContext>
InvokerNode IBehavior.CreateInvokerNode(InvokerNode? next)
{
    Func<TOutContext, Task> nextFunc = next is null
        ? CompletedNextCache<TOutContext>.Next
        : next.Invoke;
    return new InvokerNode<TInContext, TOutContext>(this, nextFunc);
}

// Per-invocation call inside InvokerNode<TInContext, TOutContext>
public override Task Invoke(IBehaviorContext context)
    => behavior.Invoke((TInContext)context, next);
```

- **Measured result (`#7631`, depth 10):**

| Metric | Expression trees | Prewired |
| --- | ---: | ---: |
| Pipeline warmup | 672.160 µs | **2.021 µs** (~330× faster) |
| Successful invocation | 28.01 ns | **20.94 ns** (25–29% faster across depths, 0 B allocated) |

- **Takeaway:** Removing runtime codegen delivered faster startup, faster steady-state dispatch, *and* Native AOT compatibility in one move.

---

### 6. Moving Handler Discovery from Startup to Compile Time

- **PRs:** [Particular/NServiceBus#7439](https://github.com/Particular/NServiceBus/pull/7439) · [#7597](https://github.com/Particular/NServiceBus/pull/7597) · [Generator approved output](https://github.com/Particular/NServiceBus/blob/1cc8b5468fad92127a29fa1277a8814cde1e9652/src/NServiceBus.Core.Analyzer.Tests.Roslyn5/ApprovalFiles/AddHandlerGeneratorTests.BasicHandlers.approved.txt) · [Interceptor approved output](https://github.com/Particular/NServiceBus/blob/1cc8b5468fad92127a29fa1277a8814cde1e9652/src/NServiceBus.Core.Analyzer.Tests.Roslyn5/ApprovalFiles/AddHandlerInterceptorTests.BasicHandlers.approved.txt)
- **Problem:** Scanning assemblies with `assembly.GetTypes()` and `GetInterfaces()` repeats work on every cold start and hides handler types from the IL trimmer.
- **Four progressive steps:**
  1. **Explicit handler registration:** `configuration.AddHandler<OrderCreatedHandler>()` removes assembly scanning, but still needs `GetInterfaces()` to find `OrderCreated`.
  2. **Hand-written boring registration:** Knowing both types reduces registration to two direct calls (great if you only have a couple of handlers; drifts as soon as handlers implement multiple interfaces or messages gain base classes).
  3. **Source-generated method (`[Handler]`):** Emits a direct method (`configuration.Handlers.SalesAssembly.Orders.AddOrderCreatedHandler()`) with static type references visible to the trimmer.
  4. **Compile-time interceptor (`[InterceptsLocation]`):** Optional ergonomic layer that keeps the familiar `configuration.AddHandler<OrderCreatedHandler>()` call site and redirects it at compile time — trading a slightly less obvious step-in path during debugging for unchanged caller syntax.
- **Boundary check (plugins):** A host generator can't register a type it never saw. On a JIT host that supports dynamic loading, keep runtime discovery or let the plugin register itself. Native AOT cannot load a new managed assembly after publication.
- **Cold-start check:** Verify the published app handles the message, then time a cold start through the first completed order under identical hosting and publish settings. The 330× result measures pipeline construction alone.
- **Decision rule:** Write the desired output for two real types and underline what varies.
  - Predictable from source + painful to keep in sync → **source generator**
  - Depends on deployment config → **startup wiring** (like the pipeline)
  - Only a handful of static entries → **ship the hand-written code**

---

## Closing Checklist (Before Reaching for Another Language)

**Worked example:** Suppose 10,000 orders/s arrive and we complete 9,000/s. After ten minutes, 600,000 orders are waiting. To clear them in the next ten minutes while arrivals continue, we need `10,000 + 600,000 ÷ 600 = 11,000` completions/s. With the same hardware and order mix, if CPU remains the limit, we need to cut CPU per order by `1 − 9,000 ÷ 11,000 ≈ 18.2%`. That's a load-test target, not a measured outcome.

Ask these three questions before spending a week micro-optimizing or proposing a rewrite:

1. **Can this change close the gap?** Eliminating a 5% slice can't save 18.2%. Weight each saving by how often the work happens. If only one order in a hundred is delayed, saving 640 B per routing key saves 64 KB/s at 10,000 orders/s. Measure the combined changes at your latency target.
2. **What do we already know — and when?** Size before writing, common cardinality before reaching for a dictionary, owner before copying, call shape before startup, handler pairs at compile time. Leave deployment decisions to runtime.
3. **What would actually justify re-platforming?** A profile isolating a remaining runtime ceiling *after* fixing ownership and design, plus a prototype on the target stack meeting the same contract, tail latency, and operational cost.

> *If someone sketches a Rust rewrite that copies the message body once instead of three times, try that idea in C# first.*

---

## Bonus Deep Dives (Beyond the 50-Minute Talk)

### Bonus A · Atomic Dual-ID Layout & Protecting the Contract

- **PR:** [rabbitmq/rabbitmq-dotnet-client#1939](https://github.com/rabbitmq/rabbitmq-dotnet-client/pull/1939)
- **Technique:** A timed-out RPC can match up to two 32-bit reply `ProtocolCommandId` values. Packing both into an overlapping 64-bit `RawValue` lets a writer publish and a reader take-and-clear the pair atomically with a single `Interlocked.Exchange`:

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

```csharp
// Publish on timeout
Interlocked.Exchange(ref _lastTimedOutCommandIds, ids.RawValue);

// Consume and clear on receipt
long raw = Interlocked.Exchange(ref _lastTimedOutCommandIds, 0L);
```

- **Two separate decisions:** `[StructLayout(LayoutKind.Explicit)]` gives two views of the bits; `Interlocked.Exchange` provides thread safety.
- **The hidden trap:** Replacing a queue with a single slot drops timeout A if timeout B happens before A's reply arrives. Always write the contract test (*time out A → time out B → deliver A's reply*) **before** benchmarking.
- **Review rule:** *A faster implementation of a different contract makes for a very convincing benchmark.*

---

### Bonus B · Deterministic Zero-Scratch IDs Across Redelivery (`UUIDv8`)

- **PR & source:** [Particular/NServiceBus.Transport.AzureServiceBus#1368](https://github.com/Particular/NServiceBus.Transport.AzureServiceBus/pull/1368) · [GuidHelper.cs](https://github.com/Particular/NServiceBus.Transport.AzureServiceBus/blob/master/src/Transport/GuidHelper.cs)
- **Problem:** When a message arrives without a native ID or NServiceBus ID header and the broker redelivers it, `Guid.CreateVersion7(message.EnqueuedTime)` generates fresh random bits on every attempt.
- **Fix:** Map two broker-stable values (`EnqueuedTime` and `SequenceNumber`) into 16 stack-allocated bytes with UUIDv8 version/variant bits and .NET 8's big-endian `Guid(ReadOnlySpan<byte>, bool)` constructor:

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

- **Caveat:** Version and variant bits overwrite payload bits, so this is a practical transport-specific deterministic mapping, not a collision-free encoding of two full 64-bit integers.

---

## References

- [Why would you optimize this code at all?](https://www.planetgeek.ch/2026/10/27/why-would-you-optimize-this-code-at-all/)
- [Azure Service Bus: Earn the Redesign](https://www.planetgeek.ch/2026/05/22/azure-service-bus-earn-the-redesign/)
- [Pipeline Prewired Invokers (Particular Blog)](https://particular.net/blog/pipeline-prewired-invokers)
- [Particular/NServiceBus#6236](https://github.com/Particular/NServiceBus/pull/6236) — CombGuid `stackalloc` + `Span`
- [Particular/NServiceBus.Persistence.Sql#2180](https://github.com/Particular/NServiceBus.Persistence.Sql/pull/2180), [#2184](https://github.com/Particular/NServiceBus.Persistence.Sql/pull/2184), [#2185](https://github.com/Particular/NServiceBus.Persistence.Sql/pull/2185) — Bounded saga `ArrayPool<char>.Shared` + LOH cap → `StringBuilder` chunk overflow + `JsonTextReader` pooling
- [Particular/NServiceBus.RabbitMQ#1411](https://github.com/Particular/NServiceBus.RabbitMQ/pull/1411), [#1617](https://github.com/Particular/NServiceBus.RabbitMQ/pull/1617), [#1842](https://github.com/Particular/NServiceBus.RabbitMQ/pull/1842) — Routing keys (`string.Create` → `BitOperations.Log2`)
- [Azure/azure-sdk-for-net#31214](https://github.com/Azure/azure-sdk-for-net/pull/31214) — Pre-sized `MessageBody` segment copies
- [Particular/NServiceBus#7631](https://github.com/Particular/NServiceBus/pull/7631), [#7636](https://github.com/Particular/NServiceBus/pull/7636) — Prewired pipeline invokers
- [Particular/NServiceBus#7439](https://github.com/Particular/NServiceBus/pull/7439), [#7597](https://github.com/Particular/NServiceBus/pull/7597) — Explicit handler registration, source generator & interceptor
- [rabbitmq/rabbitmq-dotnet-client#1939](https://github.com/rabbitmq/rabbitmq-dotnet-client/pull/1939) — Explicit-layout atomic command IDs
- [Particular/NServiceBus#7823](https://github.com/Particular/NServiceBus/pull/7823) — `ContextBag` `[InlineArray]`
- [Particular/NServiceBus.Transport.AzureServiceBus#1368](https://github.com/Particular/NServiceBus.Transport.AzureServiceBus/pull/1368) — Deterministic `UUIDv8` helper
