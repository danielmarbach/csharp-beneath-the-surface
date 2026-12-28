import { accent, blue, white, muted, text, line, diagram, code, frame, only60 } from './walkthrough.js';

const prefix = 'b9d0183c-9cc1-4eae-96b4-';
const day = 'b577';
const time = '009450c0';
const result = prefix + day + time;

function guidRow(stage, y) {
  const days = stage >= 2 ? day : 'f058';
  const clock = stage >= 3 ? time : '410ea2a2';
  const range = (x, width, label) => line(x, y + 28, x + width, y + 28, accent) +
    text(x + width / 2, y + 91, label, accent, 36, 'middle');
  return text(1080, y, prefix, white, 70, 'end') +
    text(1080, y, days, stage === 2 ? accent : stage === 1 ? muted : white, 70) +
    text(1248, y, clock, stage === 3 ? accent : stage ? muted : white, 70) +
    ['', range(1080, 504, 'Replace six bytes'), range(1080, 168, 'Days'), range(1248, 336, 'Time of day')][stage];
}

function timestamp(stage) {
  const dayColor = stage === 2 ? accent : white;
  const timeColor = stage === 3 ? accent : white;
  return diagram('11 March 2027 at 09:00 UTC. Days occupy bytes 10 and 11; time occupies bytes 12 through 15.',
    text(400, 63, '2027-03-11', dayColor, 56, 'middle') + text(1230, 63, '09:00:00 UTC', timeColor, 56, 'middle') +
    text(400, 142, '46,455 days since 1900-01-01', muted, 36, 'middle') +
    text(1230, 142, '32,400,000 ms ÷ 3.333333', muted, 36, 'middle') +
    text(400, 235, '46,455 → B5 77', dayColor, 46, 'middle') +
    text(1230, 235, '9,720,000 → 00 94 50 C0', timeColor, 46, 'middle') +
    line(28, 307, 1610, 307, blue) + guidRow(stage, 442));
}

export function workedGuid() {
  const examples = [result, '27bc154f-8217-451a-b359-b577009451ec', '8fc38417-e182-4bb9-985a-b57700945318'];
  return [
    frame('Start with one random GUID', diagram('One sample return value from Guid.NewGuid()',
      text(64, 143, 'Guid.NewGuid()', muted, 48) + guidRow(0, 442)),
      'Freeze this random GUID and the clock for both implementations. Follow the last group of twelve hex digits.'),
    frame('Take the conference date at 09:00 UTC', timestamp(0),
      'The date counts days from 1900. For the time, divide milliseconds since midnight by the original constant and truncate.'),
    frame('Keep the first ten bytes', timestamp(1), 'Two hex digits per byte. We can replace the entire final group.'),
    frame('Write the day count at offset 10', timestamp(2), 'Replace f058 with b577. The last four bytes are still random.'),
    frame('Write the time at offset 12', timestamp(3), 'Replace 410ea2a2 with 009450c0. We now have the full CombGuid.'),
    frame('Three sagas, one second apart', diagram('Three different random prefixes with increasing SQL Server sort suffixes',
      text(0, 68, 'UTC', muted, 34) + text(315, 68, 'Different random prefixes', muted, 34) +
      examples.map((guid, i) => {
        const y = 180 + i * 110;
        return text(0, y, `09:00:0${i}`, white, 47) + text(1150, y, guid.slice(0, -12), white, 58, 'end') +
          text(1150, y, guid.slice(-12), accent, 58);
      }).join('') + line(1150, 444, 1568, 444, accent) + text(1568, 515, 'SQL Server compares these bytes first', accent, 36, 'end')),
      'Read down the right edge. Only the final six bytes carry time. Within one time bucket, creation order is not guaranteed.'),
  ];
}

export function dayWrite(original, source) {
  const view = (lines, stage) => code(source, lines, 'CombGuid.cs', true) + diagram('Keep B5 77 from the big-endian day count and copy to offsets 10 and 11',
    text(60, 65, 'daysArray', muted, 36) + text(360, 65, '00 00', muted, 52) + text(548, 65, 'B5 77', accent, 52) +
    (stage === 2 ? line(627, 92, 1164, 190, accent) : '') + guidRow(stage, 270), 390);
  return [only60(frame(original.title, view('2', 1), 'The PR as merged went through a four-byte scratch span. Writing 46,455 as a big-endian Int32 gives four bytes. Which two do we need?')),
    only60(frame('Copy only the low two bytes', view('3', 2), original.note)),
    frame('Same 16 bytes. Three fewer allocations.', diagram('Identical output from the original and optimized implementations',
      text(40, 65, 'Original', muted) + text(40, 158, result, white, 68) +
      text(40, 325, 'Optimized', muted) + text(40, 418, result, white, 68) +
      line(1020, 455, 1508, 455, accent)), 'Same input GUID and timestamp. We changed the scratch space, not the identifier.',
      'Fixed input · 2027-03-11 at 09:00:00 UTC')];
}
