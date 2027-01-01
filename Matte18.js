// Matte18 0.2.0. Presentation only. All view lookups use the host's UI API.
(function () {
  'use strict';
  const tag = 'Matte18 0.2.0 · ';
  const Glass = cls('UIGlassEffect'), Blur = cls('UIBlurEffect');
  const Tables = cls('NSMapTable'), Color = cls('UIColor');
  if (!Blur || !Tables) { log(tag + 'нет поддержки материалов'); return; }
  const hasPanels = !!cls('MTMaterialView');
  const map = () => Tables.weakToStrongObjectsMapTable();
  const original = map(), installed = map(), oldTone = map(), newTone = map();
  const borders = map(), shadows = map(), panels = map();
  if (![original,installed,oldTone,newTone,borders,shadows,panels].every(Boolean)) {
    log(tag + 'не удалось сохранить настройки вида'); return;
  }
  let running = false, cancel = null, options, material, tint, last = '', reported = false, warned = false;
  const same = (a,b) => a === b || !!(a && b && a.isEqual_(b));
  const enabled = (key,def) => {
    const n = pref(key);
    return n == null ? def : n === true || n === 1 || n === '1' || n === 'true';
  };
  function warn() {
    if (!warned) log(tag + 'часть элементов недоступна');
    warned = true;
  }
  function each(table, fn) {
    for (const v of (table.keyEnumerator().allObjects() || [])) {
      try { fn(v,table.objectForKey_(v)); } catch (_) { warn(); }
    }
    table.removeAllObjects();
  }
  function resetTone(v,ours) {
    if (ours && same(v.backgroundColor(),ours)) v.setBackgroundColor_(oldTone.objectForKey_(v) || null);
  }
  function resetBorder(l,w) {
    if (w && l.borderWidth() === 0) l.setBorderWidth_(Number(w));
  }
  function resetShadow(l,a) {
    if (a && l.shadowOpacity() === 0) l.setShadowOpacity_(Number(a));
  }
  function releaseFinish(v) {
    resetTone(v,newTone.objectForKey_(v));
    newTone.removeObjectForKey_(v);
    oldTone.removeObjectForKey_(v);
    const l=v.layer();
    resetBorder(l,borders.objectForKey_(l));
    resetShadow(l,shadows.objectForKey_(l));
    borders.removeObjectForKey_(l);
    shadows.removeObjectForKey_(l);
  }
  function restore() {
    // Restore properties separately. UIKit may have reused a control meanwhile.
    each(original,(v,old) => {
      const ours = installed.objectForKey_(v);
      if (ours && same(v.effect(),ours)) v.setEffect_(old);
    });
    installed.removeAllObjects();
    each(newTone,resetTone);
    oldTone.removeAllObjects();
    each(borders,resetBorder);
    each(shadows,resetShadow);
    panels.removeAllObjects();
  }

  // On the 393 pt reference screen one tile spans about 68 pt, with a 15 pt gap.
  // Limit the fallback to rounded tiles, never a full-screen backdrop or tiny icon.
  function tile(v) {
    if (!options.tiles || typeof device === 'undefined' || !device || !device.width) return false;
    const screen = Math.min(device.width,device.height);
    if (screen < 300 || screen > 500) return false;
    const box = v.bounds();
    if (!box || box.length !== 4) return false;
    const w=box[2], h=box[3], unit=screen*0.173, pitch=screen*0.212;
    const matches = (size,n) => Math.abs(size - unit - (n-1)*pitch) <= Math.max(4,screen*0.018);
    if (![1,2,3,4].some(n=>matches(w,n)) || ![1,2].some(n=>matches(h,n))) return false;
    const radius = v.layer().cornerRadius();
    return radius >= Math.min(w,h)*0.18 && radius >= 12;
  }

  function finish(v,stats) {
    if (tint) {
      const bg = v.backgroundColor(), ours = newTone.objectForKey_(v);
      if (!ours || !same(bg,ours)) {
        if (bg) oldTone.setObject_forKey_(bg,v);
        else oldTone.removeObjectForKey_(v);
        v.setBackgroundColor_(tint);
        const result = v.backgroundColor();
        if (result) newTone.setObject_forKey_(result,v);
      }
    }
    if (!options.edges) return;
    const l=v.layer(), width=l.borderWidth(), opacity=l.shadowOpacity();
    // Do not touch wide strokes, masks, content, hit testing or animation layers.
    if (width > 0 && width <= 1.5) {
      borders.setObject_forKey_(String(width),l);
      l.setBorderWidth_(0);
    }
    if (opacity > 0 && opacity <= 1) {
      shadows.setObject_forKey_(String(opacity),l);
      l.setShadowOpacity_(0);
    }
    if (borders.objectForKey_(l) || shadows.objectForKey_(l)) stats.edges++;
  }
  function styleEffect(v,stats) {
    let fx = v.effect();
    const ours = installed.objectForKey_(v);
    if (ours && same(fx,ours)) {
      fx = original.objectForKey_(v);
      if (fx && fx.isKindOfClass_(Blur) && !tile(v)) {
        v.setEffect_(fx);
        original.removeObjectForKey_(v);
        installed.removeObjectForKey_(v);
        releaseFinish(v);
        return;
      }
    } else {
      if (ours) {
        releaseFinish(v);
        installed.removeObjectForKey_(v);
        original.removeObjectForKey_(v);
      }
      if (!fx) return;
      const glass = Glass && fx.isKindOfClass_(Glass);
      if (!glass && !(fx.isKindOfClass_(Blur) && tile(v))) return;
      original.setObject_forKey_(fx,v);
      v.setEffect_(material);
      const result = v.effect();
      if (!result || !result.isKindOfClass_(Blur)) {
        if (!result) v.setEffect_(fx);
        original.removeObjectForKey_(v);
        return;
      }
      installed.setObject_forKey_(result,v);
    }
    if (Glass && fx && fx.isKindOfClass_(Glass)) stats.glass++;
    else stats.tiles++;
    finish(v,stats);
  }
  function scan() {
    if (!running || !material) return;
    const stats={glass:0,tiles:0,panels:0,edges:0};
    for (const v of (views('UIVisualEffectView') || [])) {
      try { styleEffect(v,stats); } catch (_) { warn(); }
    }
    if (options.tiles && hasPanels) {
      // Preserve the system's own blur on material backgrounds. Only style their UIView properties.
      for (const v of (views('MTMaterialView') || [])) {
        try {
          if (installed.objectForKey_(v)) continue;
          if (tile(v)) {
            if (!panels.objectForKey_(v)) panels.setObject_forKey_('1',v);
            finish(v,stats);
            stats.panels++;
          } else if (panels.objectForKey_(v)) {
            releaseFinish(v);
            panels.removeObjectForKey_(v);
          }
        } catch (_) { warn(); }
      }
    }
    const text='стекло ' + stats.glass + ', плитки ' + stats.tiles + ', фоны ' + stats.panels + ', края ' + stats.edges;
    const found=stats.glass+stats.tiles+stats.panels>0;
    if (!last || (found && !reported) || (options.diagnostics && text !== last)) log(tag+text);
    if (found) reported=true;
    last=text;
  }

  function configure(on) {
    if (cancel) { cancel(); cancel=null; }
    if (running) restore();
    running=!!on;
    if (!running) { log(tag+'выключен'); return; }
    const tone=pref('tone');
    const strength=tone == null ? 20 : Math.max(0,Math.min(45,Number(tone)||0));
    options={tiles:enabled('tiles',true),edges:enabled('edges',true),diagnostics:enabled('diagnostics',false)};
    const thick=enabled('thick',false);
    material=Blur.effectWithStyle_(thick ? 9 : 8);
    tint=strength && Color ? Color.systemBackgroundColor().colorWithAlphaComponent_(strength/100) : null;
    if (!material) { log(tag+'материал недоступен'); return; }
    last=''; reported=false; warned=false;
    log(tag+'активен · '+(thick?'плотный':'обычный')+' · тон '+strength+'%');
    scan();
    cancel=every(1.25,scan);
  }
  onSwitch(configure);
  onPrefs(function () { if (running) configure(true); });
  configure(true);
})();
