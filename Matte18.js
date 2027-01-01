// Matte18 0.1.0 — presentation only. Uses the views and settings supplied by jinsb.
(function () {
  'use strict';
  const Glass = cls('UIGlassEffect');
  const Blur = cls('UIBlurEffect');
  const Tables = cls('NSMapTable');
  if (!Glass || !Blur || !Tables) {
    log('Matte18: необходимы UIGlassEffect, UIBlurEffect и NSMapTable.');
    return;
  }

  // Weak keys let UIKit dispose of transient controls as usual.
  const original = Tables.weakToStrongObjectsMapTable();
  const applied = Tables.weakToStrongObjectsMapTable();
  if (!original || !applied) return;
  let stop = null;
  let active = false;
  let material = null;
  let reported = false;
  let warned = false;

  function reportError() {
    if (!warned) log('Matte18: не удалось обработать один из элементов.');
    warned = true;
  }

  function scan() {
    if (!active || !material) return;
    let count = 0;
    const items = views('UIVisualEffectView') || [];
    for (const view of items) {
      try {
        const current = view.effect();
        // Leave ordinary blurs, vibrancy, containers and content alone.
        if (!current || !current.isKindOfClass_(Glass)) continue;
        original.setObject_forKey_(current, view);
        view.setEffect_(material);
        // UIVisualEffectView copies its effect. Remember the actual copy.
        const result = view.effect();
        if (result && result.isKindOfClass_(Blur)) {
          applied.setObject_forKey_(result, view);
          count++;
        } else {
          if (!result) view.setEffect_(current);
          applied.removeObjectForKey_(view);
          original.removeObjectForKey_(view);
        }
      } catch (_) { reportError(); }
    }
    if (count && !reported) {
      log('Matte18: первая замена, элементов — ' + count);
      reported = true;
    }
  }

  function restore() {
    const keys = original.keyEnumerator().allObjects() || [];
    for (const view of keys) {
      try {
        const previous = original.objectForKey_(view);
        const ours = applied.objectForKey_(view);
        const now = view.effect();
        // A reused control may already have a different appearance.
        if (previous && ours && now && now.isEqual_(ours)) view.setEffect_(previous);
      } catch (_) { reportError(); }
    }
    original.removeAllObjects();
    applied.removeAllObjects();
  }

  function configure(enabled) {
    if (stop) { stop(); stop = null; }
    if (active) restore();
    active = !!enabled;
    if (!active) return;
    // Adaptive UIKit styles: systemMaterial (8) and systemThickMaterial (9).
    material = Blur.effectWithStyle_(pref('thick') ? 9 : 8);
    if (!material) return;
    reported = false;
    scan();
    // Discover newly opened panels without modifying method implementations.
    stop = every(1.5, scan);
    after(8, function () {
      if (active && !reported) log('Matte18: пока нет совместимых элементов UIGlassEffect.');
    });
  }

  onSwitch(configure);
  onPrefs(function () { if (active) configure(true); });
  configure(true);
})();
