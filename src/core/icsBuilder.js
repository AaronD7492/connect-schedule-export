/**
 * Builds an iCalendar (RFC 5545) file from kept activities.
 * All times are written in UTC; event UIDs come from the Connect activity ID,
 * so re-importing a newer export updates events instead of duplicating them.
 */

import { typeLabel } from './parser.js';

const CRLF = '\r\n';
const UID_DOMAIN = 'connect-schedule-export';
export const CATEGORY = 'Work schedule';
const SEQUENCE_EPOCH = Date.UTC(2026, 0, 1);

/**
 * Version number for every event in an export: minutes since Jan 1, 2026.
 * Each new export has a higher number, which tells calendar apps that
 * re-imported events with the same UID are newer versions, not new events.
 */
export function sequenceFor(now) {
  return Math.max(0, Math.floor((now.getTime() - SEQUENCE_EPOCH) / 60000));
}
const encoder = new TextEncoder();

/** Escape TEXT values: backslash, semicolon, comma, new line. */
export function escapeText(value) {
  return String(value)
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

/** Fold a content line so no physical line exceeds 75 octets (UTF-8 safe). */
export function foldLine(line) {
  if (encoder.encode(line).length <= 75) return line;
  const parts = [];
  let current = '';
  let bytes = 0;
  for (const ch of line) {
    const size = encoder.encode(ch).length;
    if (bytes + size > 75) {
      parts.push(current);
      current = ' ' + ch; // continuation lines start with one space
      bytes = 1 + size;
    } else {
      current += ch;
      bytes += size;
    }
  }
  parts.push(current);
  return parts.join(CRLF);
}

/** Date -> 20261115T154500Z */
export function formatUtc(date) {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function clampMinutes(value) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return 15;
  return Math.min(1440, Math.max(0, n));
}

const pad2 = (n) => String(n).padStart(2, '0');
const DAY_MS = 86400000;

/** {year, month, day} -> 20261212 */
export function formatDate({ year, month, day }) {
  return `${year}${pad2(month)}${pad2(day)}`;
}

/** The day after a {year, month, day} date. */
function nextDay({ year, month, day }) {
  const d = new Date(Date.UTC(year, month - 1, day) + DAY_MS);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

/**
 * Alert time for the all-day update reminder: 9:00 AM, `days` days before the day.
 * All-day events start at midnight, so 3 days before at 9 AM is -P2DT15H.
 */
export function updateReminderTrigger(days) {
  const n = Math.min(14, Math.max(0, Math.round(Number(days) || 0)));
  return n === 0 ? 'PT9H' : `-P${n - 1}DT15H`;
}

export const UPDATE_REMINDER_SUMMARY = 'Update your work schedule';

/**
 * Lines for the all-day "Update your work schedule" event on the last exported day.
 * Its UID depends only on the date, so re-importing the same schedule doesn't add it twice.
 *
 * @param {{ date: {year:number, month:number, day:number}, alertDays: number, url?: string, label: string }} reminder
 */
function updateReminderLines(reminder, stamp, sequence) {
  const date = formatDate(reminder.date);
  let description =
    `Your exported work schedule ends on ${reminder.label}. ` +
    'Open your Agent Schedule page and run Export schedule to get the newest version.';
  if (reminder.url) description += `\n${reminder.url}`;
  const lines = [
    'BEGIN:VEVENT',
    `UID:schedule-update-${date}@${UID_DOMAIN}`,
    `DTSTAMP:${stamp}`,
    `LAST-MODIFIED:${stamp}`,
    `SEQUENCE:${sequence}`,
    `DTSTART;VALUE=DATE:${date}`,
    `DTEND;VALUE=DATE:${formatDate(nextDay(reminder.date))}`,
    `SUMMARY:${escapeText(UPDATE_REMINDER_SUMMARY)}`,
    `DESCRIPTION:${escapeText(description)}`,
  ];
  if (reminder.url) lines.push(`URL:${reminder.url}`);
  lines.push(
    `CATEGORIES:${escapeText(CATEGORY)}`,
    'TRANSP:TRANSPARENT',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeText(UPDATE_REMINDER_SUMMARY)}`,
    `TRIGGER:${updateReminderTrigger(reminder.alertDays)}`,
    'END:VALARM',
    'END:VEVENT',
  );
  return lines;
}

/** The calendar title for an activity, after any user rename. */
export function summaryFor(activity, renames = {}) {
  const renamed = renames[activity.name];
  return typeof renamed === 'string' && renamed.trim() ? renamed.trim() : activity.name;
}

/**
 * @param {Array<import('./parser.js').Activity>} activities kept activities
 * @param {{
 *   remindersOn?: boolean, reminderMinutes?: number,
 *   renames?: Record<string, string>, excludedNames?: string[],
 *   now?: Date, calendarName?: string,
 *   updateReminder?: { date: {year:number, month:number, day:number}, alertDays: number, url?: string, label: string } | null
 * }} [options]
 * @returns {{ text: string, eventCount: number }}
 */
export function buildCalendar(activities, options = {}) {
  const {
    remindersOn = false,
    reminderMinutes = 15,
    renames = {},
    excludedNames = [],
    now = new Date(),
    calendarName = 'Work schedule',
    updateReminder = null,
  } = options;

  const excluded = new Set(excludedNames.map((n) => n.trim().toLowerCase()));
  const minutes = clampMinutes(reminderMinutes);
  const stamp = formatUtc(now);
  const sequence = sequenceFor(now);

  const lines = [
    'BEGIN:VCALENDAR',
    'PRODID:-//connect-schedule-export//EN',
    'VERSION:2.0',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(calendarName)}`,
  ];

  let eventCount = 0;
  for (const activity of activities) {
    if (excluded.has(activity.name.trim().toLowerCase())) continue;
    if (!activity.id || !activity.startUtc || !activity.endUtc) continue;
    if (activity.endUtc <= activity.startUtc) continue; // never write zero-length events

    const summary = summaryFor(activity, renames);
    let description = `Type: ${typeLabel(activity.type)}`;
    if (activity.paid !== null && activity.paid !== undefined) {
      description += `\nPaid: ${activity.paid ? 'Yes' : 'No'}`;
    }

    lines.push(
      'BEGIN:VEVENT',
      `UID:${activity.id}@${UID_DOMAIN}`,
      `DTSTAMP:${stamp}`,
      `LAST-MODIFIED:${stamp}`,
      `SEQUENCE:${sequence}`,
      `DTSTART:${formatUtc(activity.startUtc)}`,
      `DTEND:${formatUtc(activity.endUtc)}`,
      `SUMMARY:${escapeText(summary)}`,
      `DESCRIPTION:${escapeText(description)}`,
      `CATEGORIES:${escapeText(CATEGORY)}`,
      'TRANSP:OPAQUE',
    );
    if (remindersOn) {
      lines.push(
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        `DESCRIPTION:${escapeText(summary)}`,
        `TRIGGER:-PT${minutes}M`,
        'END:VALARM',
      );
    }
    lines.push('END:VEVENT');
    eventCount += 1;
  }

  if (updateReminder && eventCount > 0) lines.push(...updateReminderLines(updateReminder, stamp, sequence));

  lines.push('END:VCALENDAR');
  return { text: lines.map(foldLine).join(CRLF) + CRLF, eventCount };
}
