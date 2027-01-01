// Matte18 0.3.0. Presentation only. All view lookups use the host's UI API.
(function () {
  'use strict';
  const tag = 'Matte18 0.3.0 · ';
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
  }

  // Visual styling of existing Control Center modules. No UI event interception.
  const Visual = cls('UIVisualEffectView');
  const plates = map(), mine = map(), seen = map();
  const anchors = ['CCUIContentModuleContentContainerView','CCUIControlHostView',
    'CCUIContentModuleContainerView','CCUIControlTemplateView','CCUIButtonModuleView'];
  const surfaces = ['CCUIGlassModuleBackgroundView','CCUIContentModuleBackgroundView',
    'CCUIModuleBackgroundView','CCUIModuleMaterialBackgroundView','CCUIControlCenterMaterialView',
    'MTMaterialView','_UIGlassEffectView','UIVisualEffectView'];
  let palette=[], controls=[], containers=[], anchor='', ccLast='';
  function matchesClass(v,list) {
    for (const C of list) if (v.isKindOfClass_(C)) return true;
    return false;
  }
  function sizeOK(box) {
    return box && box.length===4 && box[2]>=46 && box[2]<=450 &&
      box[3]>=46 && box[3]<=220 && box[2]*box[3]<80000;
  }
  function contentFree(v,depth) {
    // Never draw over labels, tappable controls, images, content or an unknown deep subtree.
    if (matchesClass(v,controls)) return false;
    const subs=v.subviews() || [];
    if (!subs.length) return true;
    if (!depth || subs.length>8) return false;
    return subs.every(child=>contentFree(child,depth-1));
  }
  function background(root,w,h) {
    // Walk only the leading, module-sized background branch. Stop before foreground controls.
    let parent=root;
    for (let depth=0;depth<4;depth++) {
      let next=null;
      for (const child of (parent.subviews() || []).slice(0,8)) {
        if (mine.objectForKey_(child) || child.isHidden() || child.alpha()<0.1) continue;
        const frame=child.frame();
        if (!frame || Math.abs(frame[2]-w)>5 || Math.abs(frame[3]-h)>5 ||
            Math.abs(frame[0])>5 || Math.abs(frame[1])>5) continue;
        if (matchesClass(child,palette) && contentFree(child,4)) {
          return {parent:parent,base:child};
        }
        if (matchesClass(child,controls) && !matchesClass(child,containers)) break;
        next=child;
        break;
      }
      if (!next) break;
      parent=next;
    }
    return {parent:root,base:null};
  }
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
    if (!sizeOK(b) || host.isHidden() || host.alpha()<0.1 || !host.window()) return;
    stats.units++;
    const w=b[2], h=b[3];
    let plate=plates.objectForKey_(host);
    // Keep an installed backdrop while UIKit is laying out the same module.
    if (plate) {
      const current=plate.bounds();
      if (plate.isDescendantOfView_(host) && Math.abs(current[2]-w)<1 && Math.abs(current[3]-h)<1) {
        seen.setObject_forKey_('1',host);
        if (mine.objectForKey_(plate)==='surface') stats.surface++;
        else stats.under++;
        return;
      }
      removePlate(host,plate);
    }
    const target=background(host,w,h);
    const parent=target.parent;
    if (matchesClass(parent,[Visual])) return;
    const frame=target.base ? target.base.frame() : b;
    const short=Math.min(frame[2],frame[3]);
    const measured=(target.base || host).layer().cornerRadius();
    const radius=measured>4 ? Math.min(short/2,measured) : (short <= 90 ? short/2 : 32);
    plate=Visual.alloc().initWithEffect_(material);
    if (!plate) return;
    plate.setUserInteractionEnabled_(false);
    plate.setAccessibilityElementsHidden_(true);
    plate.setFrame_(frame);
    plate.setClipsToBounds_(true);
    plate.layer().setCornerRadius_(radius);
    if (tint) plate.contentView().setBackgroundColor_(tint);
    // A verified, content-free decorative background can sit below our blur.
    // Unknown module structures only get a backmost plate. No native view is hidden.
    if (target.base) parent.insertSubview_aboveSubview_(plate,target.base);
    else parent.insertSubview_atIndex_(plate,0);
    if (!plate.isDescendantOfView_(host)) { plate.removeFromSuperview(); return; }
    plates.setObject_forKey_(plate,host);
    mine.setObject_forKey_(target.base?'surface':'under',plate);
    seen.setObject_forKey_('1',host);
    if (target.base) stats.surface++;
    else stats.under++;
  }
  function scanModules() {
    if (!options.tiles || !Visual) return;
    let group=[], name='';
    for (const n of (anchor ? [anchor,...anchors.filter(x=>x!==anchor)] : anchors)) {
      if (!cls(n)) continue;
      const candidates=views(n)||[];
      if (candidates.length) { group=candidates; name=n; break; }
    }
    if (name!==anchor) {
      clearPlates();
      anchor=name;
      if (anchor) {
        palette=surfaces.map(n=>cls(n)).filter(Boolean);
        controls=['UIControl','UILabel','UIImageView','UITextView','UIScrollView','UIStackView',
          'WKWebView','AVPlayerView','UIProgressView'].map(n=>cls(n)).filter(Boolean);
        containers=anchors.concat(['CCUIBaseSliderView','CCUIContinuousSliderView']).map(n=>cls(n)).filter(Boolean);
      }
    }
    const counts={units:0,surface:0,under:0};
    seen.removeAllObjects();
    for (const host of group) {
      try { renderModule(host,counts); } catch (_) { warn(); }
    }
    for (const host of (plates.keyEnumerator().allObjects() || [])) {
      if (!seen.objectForKey_(host)) removePlate(host,plates.objectForKey_(host));
    }
    const line='ПУ · модули '+counts.units+' · поверх фона '+counts.surface+' · подложки '+counts.under;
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
    let fx = v.effect();
    const ours = installed.objectForKey_(v);
    if (ours && same(fx,ours)) {
      fx = original.objectForKey_(v);
    } else {
      if (ours) {
        releaseFinish(v);
        installed.removeObjectForKey_(v);
        original.removeObjectForKey_(v);
      }
      if (!fx) return;
      const glass = Glass && fx.isKindOfClass_(Glass);
      if (!glass) return;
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
    try { scanModules(); } catch (_) { warn(); }
    for (const v of (views('UIVisualEffectView') || [])) {
      try { if (!mine.objectForKey_(v)) styleEffect(v,stats); } catch (_) { warn(); }
    }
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
    const thick=enabled('thick',false);
    material=Blur.effectWithStyle_(thick ? 9 : 8);
    tint=strength && Color ? Color.systemBackgroundColor().colorWithAlphaComponent_(strength/100) : null;
    if (!material) { log(tag+'материал недоступен'); return; }
    last=''; reported=false; warned=false;
    log(tag+'активен · '+(thick?'плотный':'обычный')+' · тон '+strength+'%');
    scan();
    cancel=every(1,scan);
  }
  onSwitch(configure);
  onPrefs(function () { if (running) configure(true); });
  configure(true);
})();
