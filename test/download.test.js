import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { isAppleMobile, calendarDataUrl, openInCalendar } from '../src/adapters/download.js';

const nav = (userAgent, platform = '', maxTouchPoints = 0) => ({ navigator: { userAgent, platform, maxTouchPoints } });

test('detects iPhone and iPad, not computers or Android', () => {
  assert.equal(isAppleMobile(nav('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari')), true);
  assert.equal(isAppleMobile(nav('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari', 'MacIntel', 5)), true); // iPadOS
  assert.equal(isAppleMobile(nav('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari', 'MacIntel', 0)), false); // Mac
  assert.equal(isAppleMobile(nav('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edg/154.0', 'Win32')), false);
  assert.equal(isAppleMobile(nav('Mozilla/5.0 (Linux; Android 15) Chrome/154.0 Mobile', 'Linux armv8l', 5)), false);
});

test('data link decodes back to the exact file', () => {
  const text = 'BEGIN:VCALENDAR\r\nSUMMARY:Caf\u00e9, #1 & co\r\nEND:VCALENDAR\r\n';
  const url = calendarDataUrl(text);
  assert.ok(url.startsWith('data:text/calendar;charset=utf-8,'));
  assert.equal(decodeURIComponent(url.slice(url.indexOf(',') + 1)), text);
});

test('opens a new tab, or this tab if pop-ups are blocked', () => {
  const dom = new JSDOM('<body></body>', { url: 'https://example.test/' });
  const opened = [];
  dom.window.open = (url, target) => (opened.push([url, target]), {});
  openInCalendar('X', { doc: dom.window.document });
  assert.deepEqual(opened, [['data:text/calendar;charset=utf-8,X', '_blank']]);
});
