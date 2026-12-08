// Service worker for ics-lab.html (test E). Runs only in the visitor's browser.
// Answers requests for lab-generated/schedule.ics with the file the page stored
// in the browser cache, so Safari sees a normal web address that returns a calendar.
// Nothing is sent to any server.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (!url.pathname.endsWith('/lab-generated/schedule.ics')) return;
  event.respondWith(
    caches.open('ics-lab')
      .then((cache) => cache.match(url.href, { ignoreSearch: true }))
      .then((hit) => hit || new Response('LAB: the helper script answered, but no test file was stored. Go back and tap Test E again.', { status: 404 })),
  );
});
