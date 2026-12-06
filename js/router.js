// Hash router glue so screens can navigate without importing main.js.
let renderer = null;

export function setRenderer(fn) {
  renderer = fn;
}

/** Re-render the current screen, keeping the scroll position. */
export function refresh() {
  if (renderer) renderer({ keepScroll: true });
}

/** Navigate to a route like 'today' or 'log?plan=w2-2026-12-05'. */
export function go(path) {
  if (location.hash === '#' + path) refresh();
  else location.hash = path;
}
