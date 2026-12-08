import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isAppleMobile, canShareFile, shareFile } from '../src/adapters/download.js';

const nav = (userAgent, platform = '', maxTouchPoints = 0) => ({ navigator: { userAgent, platform, maxTouchPoints } });

test('detects iPhone and iPad, not computers or Android', () => {
  assert.equal(isAppleMobile(nav('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari')), true);
  assert.equal(isAppleMobile(nav('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari', 'MacIntel', 5)), true); // iPadOS
  assert.equal(isAppleMobile(nav('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari', 'MacIntel', 0)), false); // Mac
  assert.equal(isAppleMobile(nav('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edg/154.0', 'Win32')), false);
  assert.equal(isAppleMobile(nav('Mozilla/5.0 (Linux; Android 15) Chrome/154.0 Mobile', 'Linux armv8l', 5)), false);
});

/** A fake browser window with a share sheet. */
function fakeView({ canShare = true, outcome = null } = {}) {
  const sharedFiles = [];
  return {
    sharedFiles,
    File: class { constructor(parts, name, opts) { this.text = parts.join(''); this.name = name; this.type = opts.type; } },
    navigator: {
      canShare: () => canShare,
      share: async ({ files }) => {
        if (outcome) throw Object.assign(new Error(outcome), { name: outcome });
        sharedFiles.push(...files);
      },
    },
  };
}

test('share is offered only when the browser can share files', () => {
  assert.equal(canShareFile(fakeView()), true);
  assert.equal(canShareFile(fakeView({ canShare: false })), false);
  assert.equal(canShareFile({ navigator: {} }), false);
});

test('shares the calendar file with its name and type', async () => {
  const view = fakeView();
  const result = await shareFile('BEGIN:VCALENDAR', 'work-schedule.ics', { doc: { defaultView: view } });
  assert.equal(result, 'shared');
  assert.equal(view.sharedFiles[0].name, 'work-schedule.ics');
  assert.equal(view.sharedFiles[0].type, 'text/calendar');
  assert.equal(view.sharedFiles[0].text, 'BEGIN:VCALENDAR');
});

test('closing the share sheet is not an error', async () => {
  assert.equal(await shareFile('X', 'a.ics', { doc: { defaultView: fakeView({ outcome: 'AbortError' }) } }), 'cancelled');
  assert.equal(await shareFile('X', 'a.ics', { doc: { defaultView: fakeView({ outcome: 'NotAllowedError' }) } }), 'failed');
});
