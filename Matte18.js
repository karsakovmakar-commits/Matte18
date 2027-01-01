// Matte18 0.3.1. Presentation only. All view lookups use the host's UI API.
(function () {
  'use strict';
  const tag = 'Matte18 0.3.1 · ';
  const Glass = cls('UIGlassEffect'), Blur = cls('UIBlurEffect');
  const Tables = cls('NSMapTable'), Color = cls('UIColor');
  if (!Blur || !Tables) { log(tag + 'нет поддержки материалов'); return; }
  const map = () => Tables.weakToStrongObjectsMapTable();
  const original = map(), installed = map(), oldTone = map(), newTone = map();
  const borders = map(), shadows = map();
  if (![original,installed,oldTone,newTone,borders,shadows].every(Boolean)) {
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
    clearPlates();
    ccHosts=[];
  }

  // Control Center has its own palette, independent of the ambient UIKit appearance.
  const Visual = cls('UIVisualEffectView'), View = cls('UIView');
  const plates = map(), mine = map(), seen = map();
  const anchors = ['CCUIContentModuleContentContainerView','CCUIControlHostView',
    'CCUIContentModuleContainerView','CCUIControlTemplateView','CCUIButtonModuleView'];
  let anchor='', ccLast='', ccColor=null, ccBlur=null, ccHosts=[];

  function removePlate(host,plate) {
    if (plate) {
      mine.removeObjectForKey_(plate);
      plate.removeFromSuperview();
    }
    plates.removeObjectForKey_(host);
  }
  function clearPlates() {
    each(plates,(_,plate)=>{ if (plate) plate.removeFromSuperview(); });
    mine.removeAllObjects(); seen.removeAllObjects();
    anchor=''; ccLast='';
  }
  function renderModule(host,stats) {
    const b=host.bounds();
    if (!b || b.length!==4 || host.isHidden() || host.alpha()<0.1 || !host.window()) return;
    const w=b[2], h=b[3];
    if (w<46 || w>450 || h<46 || h>220 || w*h>=80000) return;
    stats.units++;
    let plate=plates.objectForKey_(host);
    if (plate) {
      const current=plate.bounds();
      if (plate.isDescendantOfView_(host) && Math.abs(current[2]-w)<1 && Math.abs(current[3]-h)<1) {
        seen.setObject_forKey_('1',host);
        stats.under++;
        return;
      }
      removePlate(host,plate);
    }
    if (!ccColor && !ccBlur) return;
    const short=Math.min(w,h), measured=host.layer().cornerRadius();
    const radius=measured>4 ? Math.min(short/2,measured) : (short<=90 ? short/2 : 32);
    // Keep the native backdrop unless an explicit dark blur is requested.
    // Never use systemBackgroundColor or an adaptive light blur on these controls.
    plate=ccBlur ? Visual.alloc().initWithEffect_(ccBlur) : View.alloc().initWithFrame_(b);
    if (!plate) return;
    plate.setUserInteractionEnabled_(false);
    plate.setAccessibilityElementsHidden_(true);
    plate.setFrame_(b);
    plate.setClipsToBounds_(true);
    plate.layer().setCornerRadius_(radius);
    if (ccColor) (ccBlur ? plate.contentView() : plate).setBackgroundColor_(ccColor);
    // Nothing goes above existing controls, labels, state fills or slider thumbs.
    host.insertSubview_atIndex_(plate,0);
    if (!plate.isDescendantOfView_(host)) { plate.removeFromSuperview(); return; }
    plates.setObject_forKey_(plate,host);
    mine.setObject_forKey_('1',plate);
    seen.setObject_forKey_('1',host);
    stats.under++;
  }
  function scanModules() {
    ccHosts=[];
    if (!View) return;
    let group=[], name='';
    for (const n of (anchor ? [anchor,...anchors.filter(x=>x!==anchor)] : anchors)) {
      if (!cls(n)) continue;
      const candidates=views(n)||[];
      if (candidates.length) { group=candidates; name=n; break; }
    }
    if (name!==anchor) { clearPlates(); anchor=name; }
    ccHosts=group;
    if (!options.tiles) return;
    const counts={units:0,under:0};
    seen.removeAllObjects();
    for (const host of group) {
      try { renderModule(host,counts); } catch (_) { warn(); }
    }
    for (const host of (plates.keyEnumerator().allObjects() || [])) {
      if (!seen.objectForKey_(host)) removePlate(host,plates.objectForKey_(host));
    }
    const line='ПУ · модули '+counts.units+' · подложки '+counts.under+' · затемнение '+options.shade+'% · '+(ccBlur?'тёмное размытие':'штатное размытие');
    if (line!==ccLast) log(tag+line+(options.diagnostics && name?' · '+name:''));
    ccLast=line;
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
    const fx = v.effect();
    const ours = installed.objectForKey_(v);
    if (ours && same(fx,ours)) {
      // UIKit can move a previously styled view into a module between passes.
      if (ccHosts.some(host=>v.isDescendantOfView_(host))) {
        const previous=original.objectForKey_(v);
        if (previous) v.setEffect_(previous);
        releaseFinish(v);
        installed.removeObjectForKey_(v);
        original.removeObjectForKey_(v);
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
      if (!glass) return;
      // Keep general UIKit preferences outside Control Center, even with its switch off.
      if (ccHosts.some(host=>v.isDescendantOfView_(host))) return;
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
    stats.glass++;
    finish(v,stats);
  }
  function scan() {
    if (!running || !material) return;
    const stats={glass:0,edges:0};
    try { scanModules(); } catch (_) { warn(); return; }
    for (const v of (views('UIVisualEffectView') || [])) {
      try { if (!mine.objectForKey_(v)) styleEffect(v,stats); } catch (_) { warn(); }
    }
    ccHosts=[];
    const text='UIKit · стекло '+stats.glass+' · края '+stats.edges;
    if (!last || (stats.glass && !reported) || (options.diagnostics && text!==last)) log(tag+text);
    if (stats.glass) reported=true;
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
    const rawShade=pref('ccShade');
    options.shade=rawShade==null ? 25 : Math.min(40,Math.max(0,Number(rawShade)||0));
    ccColor=Color && options.shade ? Color.blackColor().colorWithAlphaComponent_(options.shade/100) : null;
    // UIBlurEffectStyleDark (2) never follows a light ambient appearance.
    ccBlur=Visual && enabled('ccDarkBlur',false) ? Blur.effectWithStyle_(2) : null;
    const thick=enabled('thick',false);
    material=Blur.effectWithStyle_(thick ? 9 : 8);
    tint=strength && Color ? Color.systemBackgroundColor().colorWithAlphaComponent_(strength/100) : null;
    if (!material) { log(tag+'материал недоступен'); return; }
    last=''; reported=false; warned=false;
    log(tag+'активен · UIKit '+(thick?'плотный':'обычный')+' · тон '+strength+'%');
    scan();
    cancel=every(1,scan);
  }
  onSwitch(configure);
  onPrefs(function () { if (running) configure(true); });
  configure(true);
})();
