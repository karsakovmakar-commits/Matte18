// Offline model of the public effect and settings API. No device is involved.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const crypto = require('node:crypto');
const info = require('./repo.json').packages[0];
const bytes = fs.readFileSync(info.file);
assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), info.sha256);
const body = JSON.parse(bytes);
assert.equal(body.script, fs.readFileSync('Matte18.js', 'utf8'));
assert.deepEqual(body.prefs, require('./package.json').prefs);
assert.equal(body.id, info.id);
assert.equal(body.version, info.version);
assert.ok(fs.existsSync(info.icon));
const Glass = {}, Blur = {effectWithStyle_: style => new Effect(Blur,style)};
class Effect {
  constructor(type,style) {this.type=type; this.style=style;}
  isKindOfClass_(type) {return this.type===type;}
  isEqual_(o) {return this===o;}
}
class Layer {
  constructor(r) {this.r=r;this.w=0.5;this.a=0.25;}
  cornerRadius(){return this.r;}
  borderWidth(){return this.w;}
  setBorderWidth_(n){this.w=n;}
  shadowOpacity(){return this.a;}
  setShadowOpacity_(n){this.a=n;}
}
class View {
  constructor(effect,w=68,h=68,r=34) {
    this.current=effect; this.writes=0;this.box=[0,0,w,h];this.l=new Layer(r);this.color=null;
  }
  isDescendantOfView_(){return false;}
  effect() {return this.current;}
  setEffect_(e) {this.current=new Effect(e.type,e.style); this.writes++;}
  backgroundColor(){return this.color;}
  setBackgroundColor_(c){this.color=c;}
  layer(){return this.l;}
  bounds(){return this.box;}
}
class Table extends Map {
  setObject_forKey_(value,key) {assert.ok(value!=null);this.set(key,value);}
  objectForKey_(key) {return this.get(key);}
  keyEnumerator() {return {allObjects:()=>Array.from(this.keys())};}
  removeAllObjects() {this.clear();}
  removeObjectForKey_(key) {this.delete(key);}
}
const color=a=>({alpha:a,isEqual_(other){return this===other;}});
const classes = {UIGlassEffect:Glass, UIBlurEffect:Blur, MTMaterialView:{},
  UIColor:{
    systemBackgroundColor:()=>({colorWithAlphaComponent_:a=>({...color(a),rgb:'white'})}),
    blackColor:()=>({colorWithAlphaComponent_:a=>({...color(a),rgb:'black'})})},
  NSMapTable:{weakToStrongObjectsMapTable:()=>new Table()}};
let toggle, change, timer;
const prefs=Object.fromEntries(body.prefs.filter(p=>p.key).map(p=>[p.key,p.default]));
const a=new View(new Effect(Glass,'a')), b=new View(new Effect(Glass,'b'));
const blur=(w,h,r)=>new View(Blur.effectWithStyle_(7),w,h,r);
const tile=blur(316,151,30), ordinary=blur(130,53,5), empty=new View(null), container=new View(new Effect({},0));
const full=blur(393,852,42), flat=blur(68,68,0), mini=blur(30,30,15);
const list=[ordinary,empty,container,full,flat,mini];
const panel=new View(null,151,151,30), screen=new View(null,393,852,24), panels=[];
const old=color(0.7);
a.color=old;b.l.w=3;
const logs=[];
const api={
  cls:name=>classes[name], views:name=>({UIVisualEffectView:list,MTMaterialView:panels})[name],
  device:{width:393,height:852},pref:key=>prefs[key], onSwitch:f=>toggle=f, onPrefs:f=>change=f,
  every:(s,f)=>{assert.ok(!timer);timer=f;return ()=>{timer=null;};}, log:line=>logs.push(line)
};
class Panel extends View {
  constructor(type,w=68,h=68) {
    super(null,w,h,0);this.type=type;this.parts=[];this.parent=null;this.hidden=false;
  }
  isKindOfClass_(C){return this.type===C;}
  subviews(){return this.parts.slice();}
  window(){return true;}
  isHidden(){return this.hidden;}
  alpha(){return 1;}
  frame(){return this.box;}
  isDescendantOfView_(root){return this===root || !!(this.parent && this.parent.isDescendantOfView_(root));}
  insertSubview_aboveSubview_(p,s){assert.ok(this.parts.includes(s));this.insertSubview_atIndex_(p,this.parts.indexOf(s)+1);}
  insertSubview_atIndex_(p,i){assert.equal(p.parent,null);p.parent=this;this.parts.splice(i,0,p);}
  removeFromSuperview(){if(this.parent){this.parent.parts.splice(this.parent.parts.indexOf(this),1);this.parent=null;}}
  add(p){this.insertSubview_atIndex_(p,this.parts.length);return p;}
}
class Plate extends Panel {
  constructor(){super(classes.UIVisualEffectView);this.content=new View(null);}
  initWithEffect_(e){this.current=e;return this;}
  setUserInteractionEnabled_(x){this.interactive=x;}
  setAccessibilityElementsHidden_(x){this.ignore=x;}
  setClipsToBounds_(x){this.clip=x;}
  setFrame_(x){this.box=x.slice();}
  contentView(){return this.content;}
}
class TintView extends Plate {
  initWithFrame_(box){this.type=classes.UIView;this.box=box;return this;}
}
classes.UIView={alloc:()=>new TintView()};
Layer.prototype.setCornerRadius_=function(x){this.r=x;};
Object.assign(classes,{CCUIControlHostView:{},CCUIContentModuleContentContainerView:{},
  UIVisualEffectView:{alloc:()=>new Plate()},UIControl:{},UILabel:{},UIImageView:{}});
const modules=[],alt=[],all={UIVisualEffectView:list,MTMaterialView:panels,
  CCUIContentModuleContentContainerView:modules,CCUIControlHostView:alt};
api.views=name=>all[name]||[];
vm.runInNewContext(body.script,api);
assert.match(logs[0],/активен/);
assert.ok(logs.some(l=>l.includes('ПУ · модули 0')));
const moduleView=(w,h)=>new Panel(classes.CCUIContentModuleContentContainerView,w,h);
const host=moduleView(316,151), bg=host.add(new Panel(classes.MTMaterialView,316,151));
const label=host.add(new Panel(classes.UILabel,180,40));
const nested=moduleView(151,151),wrap=nested.add(new Panel({},151,151));
const panelBg=wrap.add(new Panel(classes.MTMaterialView,151,151));
const unknown=moduleView(68,68);
const content=unknown.add(new Panel(classes.MTMaterialView));
content.add(new Panel(classes.UILabel,36,22));
const tall=moduleView(68,151), slider=tall.add(new Panel(classes.UIControl,68,151));
const big=moduleView(393,852), tiny=moduleView(30,30);
modules.push(host,nested,unknown,tall,big,tiny);
list.push(a,b,tile);panels.push(panel,screen);timer();timer();
assert.ok(logs.some(l=>l.includes('ПУ · модули 4 · подложки 4')));
const first=host.parts[0];
assert.ok(first instanceof TintView);assert.equal(first.current,null);
assert.equal(first.clip,true);assert.equal(first.l.r,32);assert.equal(first.interactive,false);
assert.equal(first.ignore,true);assert.equal(first.color.alpha,0.25);assert.equal(first.color.rgb,'black');
assert.deepEqual(host.parts,[first,bg,label]);assert.equal(wrap.parts[0],panelBg);
assert.equal(wrap.parts.length,1);assert.equal(unknown.parts[1],content);
assert.equal(tall.parts[1],slider);assert.equal(tall.parts[0].l.r,34);
assert.equal(big.parts.length+tiny.parts.length,0);
assert.equal(a.effect().style,8);assert.equal(a.writes,1);
assert.equal(a.l.w,0);assert.equal(a.l.a,0);assert.equal(b.l.w,3);
assert.equal(a.color.alpha,0.2);assert.equal(tile.effect().style,7);
assert.equal(panel.color,null);assert.equal(panel.writes,0);assert.equal(screen.color,null);
prefs.thick=true;change();assert.equal(a.effect().style,9);
assert.equal(b.effect().style,9);assert.equal(first.parent,null);
assert.equal(host.parts[0].current,null);
prefs.tiles=false;prefs.edges=false;prefs.tone=0;change();
assert.deepEqual(host.parts,[bg,label]);assert.deepEqual(wrap.parts,[panelBg]);
assert.equal(a.l.w,0.5);assert.equal(a.l.a,0.25);assert.equal(a.color,old);
prefs.tiles=true;prefs.edges=true;prefs.tone=999;prefs.diagnostics=true;change();
assert.equal(a.color.alpha,0.45);
const n=logs.length;for(let i=0;i<20;i++)timer();assert.equal(logs.length,n);
assert.equal(host.parts.length,3);assert.equal(tall.parts.length,2);
host.hidden=true;timer();assert.deepEqual(host.parts,[bg,label]);host.hidden=false;timer();
assert.equal(host.parts[0].color.alpha,0.25);
unknown.box=[0,0,393,852];timer();assert.deepEqual(unknown.parts,[content]);
modules.length=0;timer();assert.deepEqual(host.parts,[bg,label]);

// Regression: eleven modules, legacy thick=1 and tone=45, device in light appearance.
prefs.thick=1;prefs.tone=45;delete prefs.ccShade;delete prefs.ccDarkBlur;
const grid=[[316,151],[151,151],[68,151],[68,151],[151,68],[151,68],
  [68,68],[68,68],[68,68],[68,68],[68,68]].map(d=>moduleView(...d));
const foreground=grid.map((h,i)=>h.add(new Panel(i%2?classes.UIControl:classes.UILabel)));
const nativeGlass=grid[0].add(new Panel(classes.UIVisualEffectView));
nativeGlass.current=new Effect(Glass,'system');list.push(nativeGlass);
modules.push(...grid);change();timer();timer();
assert.ok(logs.some(l=>l.includes('ПУ · модули 11 · подложки 11 · затемнение 25% · штатное размытие')));
function validateGrid(alpha,dark) {
  grid.forEach((host,i)=>{
    const item=host.parts[0];
    assert.equal(item.interactive,false);assert.equal(item.ignore,true);
    assert.equal(host.parts[1],foreground[i]);assert.equal(host.parts.length,i===0?3:2);
    const c=dark ? item.content.color : item.color;
    assert.equal(c.rgb,'black');assert.equal(c.alpha,alpha);
    assert.equal(dark?item.current.style:item.current,dark?2:null);
    assert.equal(nativeGlass.effect().style,'system');
  });
}
validateGrid(0.25,false);
const reused=new Panel(classes.UIVisualEffectView);
reused.current=new Effect(Glass,'original');
list.push(reused);timer();assert.equal(reused.effect().style,9);
grid[1].add(reused);timer();
assert.equal(reused.effect().style,'original');assert.equal(reused.color,null);
assert.equal(reused.l.w,0.5);assert.equal(reused.l.a,0.25);
reused.removeFromSuperview();list.pop();
prefs.ccShade=100;change();validateGrid(0.4,false);
prefs.ccDarkBlur=true;change();validateGrid(0.4,true);
prefs.tone=0;prefs.thick=false;change();validateGrid(0.4,true);
prefs.ccDarkBlur=false;prefs.ccShade=0;change();
grid.forEach((x,i)=>assert.equal(x.parts[0],foreground[i]));
prefs.ccShade=25;prefs.thick=true;change();validateGrid(0.25,false);
prefs.tiles=false;change();grid.forEach((x,i)=>assert.equal(x.parts[0],foreground[i]));
assert.equal(nativeGlass.effect().style,'system');
list.pop();modules.length=0;prefs.tiles=true;change();
alt.push(host);timer();assert.ok(host.parts[0] instanceof TintView);
console.log('OK: 11 modules, inherited dense light tint, black-only plates, opt-in dark blur, state colors, no duplication');
const temp = new View(new Effect(Glass,'temp'));
list.push(temp);timer();temp.current=null;timer();
assert.equal(temp.current,null);assert.equal(temp.color,null);assert.equal(temp.l.a,0.25);list.pop();
b.setEffect_(Blur.effectWithStyle_(7));b.color=old;b.l.a=0.3;
list.splice(list.indexOf(b),1);
toggle(false);assert.equal(timer,null);assert.deepEqual(host.parts,[bg,label]);
assert.equal(a.effect().style,'a');assert.equal(b.effect().style,7);
assert.equal(b.color,old);assert.equal(b.l.a,0.3);
assert.equal(a.l.w,0.5);assert.equal(a.l.a,0.25);assert.equal(a.color,old);
change();assert.equal(timer,null);
toggle(true);assert.equal(a.effect().style,9);
a.setEffect_(new Effect(Glass,'new'));timer();
list.splice(list.indexOf(a),1);toggle(false);assert.equal(a.effect().style,'new');
for (const v of [ordinary,empty,container,flat,mini,screen,full]) {
  assert.equal(v.writes,0);assert.equal(v.l.w,0.5);assert.equal(v.color,null);
}
vm.runInNewContext(body.script,{...api,cls:()=>null});assert.equal(timer,null);
assert.ok(!logs.some(text=>text.includes('недоступна')));
console.log('OK: switch, density, tone, module backgrounds, nested views, foreground safety, cleanup, outlines, status, restore and excluded views');
const standalone = require('./matte.json');
for (const index of [require('./repo.json'), standalone]) {
  assert.ok(Array.isArray(index.packages));
  assert.equal(index.packages.length, 1);
  const pkg = index.packages[0];
  assert.match(pkg.id,/^[a-zA-Z0-9_-][a-zA-Z0-9._-]{0,99}$/);
  assert.equal(pkg.version, body.version);
  assert.equal(pkg.name, body.name);
}
const {iconData, ...inlinePackage} = standalone.packages[0];
assert.deepEqual(inlinePackage, body);
assert.equal(standalone.iconData, iconData);
assert.deepEqual(Buffer.from(iconData, 'base64'), fs.readFileSync(info.icon));
assert.ok(fs.statSync('matte.json').size < 1024*1024);
console.log('OK: both source indexes, bundled script, settings and icons');
