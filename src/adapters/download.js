/**
 * Hands the generated file to the browser. Nothing is uploaded anywhere.
 */

const CALENDAR_TYPE = 'text/calendar;charset=utf-8';

/** Saves the file to the device's downloads (computers, Android). */
export function downloadText(content, filename, { doc = document, mimeType = CALENDAR_TYPE } = {}) {
  const view = doc.defaultView ?? globalThis;
  const blob = new view.Blob([content], { type: mimeType });
  const url = view.URL.createObjectURL(blob);
  const link = doc.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  doc.body.appendChild(link);
  link.click();
  view.setTimeout(() => {
    view.URL.revokeObjectURL(url);
    link.remove();
  }, 60000);
}

/** True on iPhone, iPod and iPad (iPadOS reports itself as a Mac with a touch screen). */
export function isAppleMobile(view = globalThis) {
  const nav = view.navigator ?? {};
  if (/iPhone|iPad|iPod/.test(nav.userAgent ?? '')) return true;
  return nav.platform === 'MacIntel' && (nav.maxTouchPoints ?? 0) > 1;
}

function calendarFile(content, filename, view) {
  return new view.File([content], filename, { type: 'text/calendar' });
}

/** True if this browser can open the share sheet with a calendar file. */
export function canShareFile(view = globalThis) {
  const nav = view.navigator ?? {};
  if (typeof nav.share !== 'function' || typeof nav.canShare !== 'function' || typeof view.File !== 'function') return false;
  try {
    return nav.canShare({ files: [calendarFile('BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n', 'test.ics', view)] });
  } catch {
    return false;
  }
}

/**
 * Opens the share sheet with the calendar file (iPhone/iPad).
 * Safari only offers "Add All" for calendar files loaded from a web address,
 * so a downloaded file can't be added from the Files app. Sharing it to an
 * email app, sending it to yourself and opening the attachment works.
 * @returns {Promise<'shared' | 'cancelled' | 'failed'>}
 */
export async function shareFile(content, filename, { doc = document } = {}) {
  const view = doc.defaultView ?? globalThis;
  try {
    await view.navigator.share({ files: [calendarFile(content, filename, view)], title: 'Work schedule' });
    return 'shared';
  } catch (error) {
    return error?.name === 'AbortError' ? 'cancelled' : 'failed';
  }
}
