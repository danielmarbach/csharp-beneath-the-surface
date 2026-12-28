import { accent, blue, white, muted, text, box, line, diagram, strip, sequence, code, frame, only60 } from './walkthrough.js';

function chain(start, active, returning = false) {
  return diagram('Logging calls validation, which calls the handler. Control returns in reverse order.',
    ['Logging', 'Validation', 'Handler'].map((name, i) => {
      if (i < start) return '';
      const x = 15 + 565 * i, color = i === active ? accent : white;
      return box(x, 25, 460, 118, color) + text(x + 230, 100, name, color, 42, 'middle') +
        (i < 2 ? text(x + 512, 100, returning ? '←' : '→', muted, 50, 'middle') : '');
    }).join(''), 175);
}

const behavior = `async Task Invoke(OrderContext context, Func<OrderContext, Task> next)
{
    LogStarted(context);
    await next(context);
    LogCompleted(context);
}`;

const pair = strip('OrderCreatedHandler   →   <strong>OrderCreated</strong>');
const scan = `foreach (var assembly in assemblies)
foreach (var handler in assembly.GetTypes())
{
    foreach (var contract in handler.GetInterfaces())
    {
        if (!IsMessageHandler(contract)) continue;
        var message = contract.GetGenericArguments()[0];
        Register(handler, message);
    }
}`;
const register = `messageHandlerRegistry
    .AddMessageHandlerForMessage<OrderCreatedHandler, OrderCreated>();
messageMetadataRegistry
    .RegisterMessageTypeWithHierarchy(typeof(OrderCreated), []);`;
const call = `configuration.AddHandler<OrderCreatedHandler>();`;
const discovery = (title, source, lines, note, removed = '') =>
  frame(title, pair + `<div class="${removed}">${code(source, lines, 'Startup · pseudocode', true)}</div>`, note);

export const startup = {
  invoke(original) {
    const view = (active, lines, returning = false) => chain(0, active, returning) + code(behavior, lines, 'Logging behavior · simplified', true);
    return [frame('What does next actually call?', view(0, ''), 'Logging and validation both receive a delegate. Here is one complete behavior.'),
      frame('Logging hands the order to validation', view(1, '4'), original.note),
      frame('Validation hands it to the handler', view(2, '4'), 'Logging is still waiting for the rest of the chain.'),
      frame('Control returns to logging', view(0, '5', true), 'The second log statement runs after the handler and validation complete.'),
      frame('Who builds next, and when?', view(-1, '1'), 'Every behavior is handed a delegate to the rest of the chain. Somebody has to create it. On every order, or once?')];
  },
  build(original, source) {
    const view = (start, active, lines) => chain(start, active) + code(source, lines, 'Pipeline builder', true);
    return [frame('Start at the tail', view(2, 2, '1-2'), 'The handler has no successor. Its next delegate returns a completed task.', 'next: null → handler'),
      frame('Give validation its successor', view(1, 1, '4'), 'Pass the handler node into the validation node.', 'next: handler → validation'),
      frame('Give logging its successor', view(0, 0, '4'), original.note, 'next: validation → logging'),
      frame('Execute from the front', view(0, 0, '6'), 'The loop walks backwards once. Each order starts at logging.', original.caption)];
  },
  typed(original, source) {
    const view = lines => strip('Validation:   OrderContext   →   <strong>OrderContext</strong>') + code(source, lines, 'IBehavior<TInContext, TOutContext>', true);
    return [frame('What can the behavior already know?', view(''), 'For this example validation passes the same context along. Other stages can change the type.'),
      frame('The next call accepts the output type', view('3-5'), 'The tail gets a cached completed delegate. Otherwise call the next node.'),
      frame(original.title, view('6'), original.note, original.caption)];
  },
  cost(original) {
    return [original, frame('How much of a second did we save?', diagram('About 0.67 milliseconds saved out of a hypothetical one-second start',
      text(10, 70, 'Cold start · 1,000 ms', muted) + box(12, 110, 1600, 87, blue, blue) +
      '<rect x="12" y="110" width="1.072" height="87" fill="#ffa94d"/>' +
      line(12, 209, 12, 330, accent, true) + line(13, 209, 1600, 330, muted, true) +
      text(15, 392, 'Pipeline only · magnified', muted, 33) + box(15, 425, 1585, 80, accent, 'none') +
      text(52, 478, '672 µs → 2 µs', accent, 39)), 'The orange sliver at the left is barely a pixel. Against a one-second cold start, 0.67 ms is one slice. Provisioning, host initialization and connections are outside this benchmark.', 'Illustrative one-second cold start. Only pipeline construction was measured.')]
      .map((step, i) => i ? { ...step, takeaway: '0.67 ms saved. 330× faster, for one slice of the start.' } : step);
  },
  scan(original) {
    return [discovery('What is the scan looking for?', scan, '', original.note),
      discovery('Find the handler class', scan, '1-2', 'The outer loops find candidates. Follow this one class.'),
      discovery('Read its message contract', scan, '4-7', 'We can read both names directly from the class declaration.')];
  },
  explicit(original) {
    return [frame(original.title, pair + code(call, '1', 'Endpoint configuration', true), original.note, original.caption),
      discovery('We can drop the assembly search', scan, '4-7', 'Keep the remaining lines in place. Knowing the handler removes the two outer loops.', 'omit-search')];
  },
  contract(original) {
    return [discovery('What still runs at startup?', scan, '4-7', original.note, 'skip-search'),
      discovery('Supply both types directly', scan, '8', 'Now strike out interface discovery too. The remaining call is what we want to write by hand.', 'omit-contract')];
  },
  manual(original) {
    return [frame(original.title, pair + code(register, '', 'Internal registration · simplified', true), original.note, original.caption)];
  },
  generated(original) {
    return [frame('Let the compiler write those same calls', pair + code(register, '', 'AddOrderCreatedHandler.g.cs · generated body', true), 'Only the author changed. Compare the two lines with the previous slide.'),
      frame(original.title, pair + original.body, original.note, original.caption)];
  },
  caller(original) {
    return [only60(frame(original.title, code(call, '', 'Caller', true) + strip('Without interception   →   <strong>inspect interfaces</strong>'), original.note))];
  },
  intercept(original) {
    return [frame('Same caller, different destination', code(call, '', 'Caller', true) + strip('With interception      →   <strong>generated registration</strong>') +
      code(register, '', 'Intercepted call · generated body', true), 'Optional step. The generated method already solved discovery. An interceptor lets callers keep AddHandler&lt;T&gt;(): the call site does not move, the compiler redirects it. The price is one more indirection in the debugger.'), only60(original)];
  },
};
