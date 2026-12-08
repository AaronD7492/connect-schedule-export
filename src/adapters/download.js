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

/** The calendar file as a data: link, which Safari opens as calendar events instead of a download. */
export function calendarDataUrl(content) {
  return `data:${CALENDAR_TYPE},${encodeURIComponent(content)}`;
}

/**
 * iPhone/iPad: open the calendar data directly so Safari shows its
 * "Add All" calendar screen. A downloaded .ics goes to the Files app,
 * which can't add events to Calendar.
 * Opens in a new tab so the schedule page stays where it is.
 */
export function openInCalendar(content, { doc = document } = {}) {
  const view = doc.defaultView ?? globalThis;
  const url = calendarDataUrl(content);
  const opened = view.open(url, '_blank');
  if (!opened) view.location.href = url; // pop-up blocked: open in this tab instead
}
