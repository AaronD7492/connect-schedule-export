import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createPanel } from '../src/ui/panel.js';
import { normalizeSettings } from '../src/adapters/settings.js';

const TYPES = ['On Queue', 'On Queue - In Office', 'Meal', 'Project'];

function openSettings(settings = normalizeSettings({}), otherTypeNames = []) {
  const doc = new JSDOM('<body></body>').window.document;
  const panel = createPanel(doc, { version: 'test' });
  const saved = [];
  let backs = 0;
  panel.showSettings({ typeNames: TYPES, otherTypeNames, settings, canSave: true, onSave: (s) => saved.push(s), onBack: () => (backs += 1) });
  const $ = (sel) => panel.root.querySelector(sel);
  const $$ = (sel) => [...panel.root.querySelectorAll(sel)];
  const save = () => $$('button').find((b) => b.textContent === 'Save').click();
  return { panel, $, $$, save, saved, backs: () => backs };
}

test('settings screen shows current values, minutes disabled while reminders are off', () => {
  const { $, $$ } = openSettings();
  assert.equal($('h2').textContent, 'Settings');
  assert.equal($$('input[role=switch]')[0].checked, false);
  assert.equal($('input[type=number]').disabled, true);
  assert.equal($('input[type=number]').value, '15');
  assert.equal($$('input[type=radio]').find((r) => r.checked).value, 'all');
  assert.equal($$('.type-row').length, 4);
});

test('saving collects reminders, scope, renames and exclusions', () => {
  const { $, $$, save, saved } = openSettings();
  const toggle = $$('input[role=switch]')[0];
  toggle.checked = true;
  toggle.dispatchEvent(new toggle.ownerDocument.defaultView.Event('change'));
  assert.equal($('input[type=number]').disabled, false);
  $('input[type=number]').value = '20';
  $$('input[type=radio]').find((r) => r.value === 'current').checked = true;
  const rows = $$('.type-row');
  rows[0].querySelector('input[type=text]').value = '  Work  ';
  rows[2].querySelector('input[type=checkbox]').checked = false;
  save();
  assert.deepEqual(saved, [
    { remindersOn: true, reminderMinutes: 20, renames: { 'On Queue': 'Work' }, excludedNames: ['Meal'], extraWorkTypes: [], updateReminderOn: true, updateReminderDays: 3, scope: 'current' },
  ]);
});

test('invalid minutes are rejected with a message', () => {
  const { $, save, saved } = openSettings(normalizeSettings({ remindersOn: true }));
  $('input[type=number]').value = '2000';
  save();
  assert.equal(saved.length, 0);
  assert.match($('.error').textContent, /0 to 1440/);
});

test('back button returns without saving', () => {
  const { $, saved, backs } = openSettings();
  $('.back').click();
  assert.equal(backs(), 1);
  assert.equal(saved.length, 0);
});

test('ready view has Download and Settings; names come from page text safely', () => {
  const doc = new JSDOM('<body></body>').window.document;
  const panel = createPanel(doc, { version: 'test' });
  let downloads = 0;
  let settings = 0;
  panel.showReady({
    heading: 'Done',
    lines: [],
    skipped: [['<img src=x onerror=alert(1)>', 1]],
    notes: [],
    preview: [],
    moreCount: 0,
    onDownload: () => (downloads += 1),
    onSettings: () => (settings += 1),
  });
  const buttons = [...panel.root.querySelectorAll('button')];
  buttons.find((b) => b.textContent === 'Download .ics').click();
  buttons.find((b) => b.textContent === 'Settings').click();
  assert.equal(downloads, 1);
  assert.equal(settings, 1);
  assert.equal(panel.root.querySelector('img'), null); // rendered as text, not HTML
});

test('other types found on the schedule can be counted as work and renamed', () => {
  const { $$, save, saved } = openSettings(normalizeSettings({ extraWorkTypes: ['Training'] }), ['Training', 'Paid Absent']);
  assert.ok($$('h3').some((h) => h.textContent === 'Other types on your schedule'));
  const rows = $$('.type-row');
  assert.equal(rows.length, 6);
  const training = rows.find((r) => r.textContent.includes('Training'));
  const absent = rows.find((r) => r.textContent.includes('Paid Absent'));
  assert.equal(training.querySelector('input[type=checkbox]').checked, true); // remembered
  assert.equal(absent.querySelector('input[type=checkbox]').checked, false); // off by default
  training.querySelector('input[type=text]').value = 'Team training';
  save();
  assert.deepEqual(saved[0].extraWorkTypes, ['Training']);
  assert.equal(saved[0].renames.Training, 'Team training');
});

test('no other-types section when every type is already on the list', () => {
  const { $$ } = openSettings();
  assert.ok(!$$('h3').some((h) => h.textContent === 'Other types on your schedule'));
});

test('update reminder can be turned off or given a different number of days', () => {
  const { $$, save, saved } = openSettings();
  const [, updateSwitch] = $$('input[role=switch]');
  const daysInput = $$('input[type=number]')[1];
  assert.equal(updateSwitch.checked, true);
  assert.equal(daysInput.value, '3');
  daysInput.value = '7';
  save();
  assert.equal(saved[0].updateReminderOn, true);
  assert.equal(saved[0].updateReminderDays, 7);
  updateSwitch.checked = false;
  updateSwitch.dispatchEvent(new updateSwitch.ownerDocument.defaultView.Event('change'));
  assert.equal(daysInput.disabled, true);
  save();
  assert.equal(saved[1].updateReminderOn, false);
});

test('update reminder days outside 0-14 are rejected', () => {
  const { $$, save, saved } = openSettings();
  $$('input[type=number]')[1].value = '30';
  save();
  assert.equal(saved.length, 0);
  assert.ok($$('.error').some((e) => /0 to 14/.test(e.textContent)));
});

test('on iPhone the ready view leads with Share file and explains the steps', () => {
  const doc = new JSDOM('<body></body>').window.document;
  const panel = createPanel(doc, { version: 'test' });
  let shared = 0;
  panel.showReady({ heading: 'Done', lines: [], skipped: [], notes: [], preview: [], moreCount: 0,
    onDownload: () => {}, onShare: () => (shared += 1) });
  const buttons = [...panel.root.querySelectorAll('.actions button')];
  assert.equal(buttons[0].textContent, 'Share file');
  assert.equal(buttons[0].className, 'primary');
  assert.equal(buttons[1].textContent, 'Download .ics');
  assert.match(panel.root.querySelector('.actions p').textContent, /Add All/);
  buttons[0].click();
  assert.equal(shared, 1);
});
