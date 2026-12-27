/**
 * Service worker registration.
 *
 * Registers only on the canonical host and local loopback hosts. Never
 * registers on `*.pages.dev` so Pages middleware always handles redirects there.
 */
(function () {
  if (!('serviceWorker' in navigator)) return;

  var host = window.location.hostname;
  var allowed =
    host === 'zine.rileyperalta.com' ||
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '[::1]';
  if (!allowed) return;

  window.addEventListener('load', function () {
    navigator.serviceWorker.register('/sw.js', { scope: '/' });
  });
})();
