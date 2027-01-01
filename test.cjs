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
  UIColor:{systemBackgroundColor:()=>({colorWithAlphaComponent_:color})},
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
vm.runInNewContext(body.script,api);
assert.match(logs[0],/активен/);
list.push(a,b,tile);panels.push(panel,screen);timer();timer();
assert.equal(a.effect().style,8);assert.equal(a.writes,1);
assert.equal(a.l.w,0);assert.equal(a.l.a,0);assert.equal(b.l.w,3);
assert.equal(a.color.alpha,0.2);assert.equal(tile.effect().style,8);
assert.equal(panel.color.alpha,0.2);assert.equal(panel.writes,0);assert.equal(screen.color,null);
assert.ok(logs.some(l=>l.includes('стекло 2, плитки 1, фоны 1')));
prefs.thick=true;change();assert.equal(a.effect().style,9);
assert.equal(b.effect().style,9);
prefs.tiles=false;prefs.edges=false;prefs.tone=0;change();
assert.equal(tile.effect().style,7);assert.equal(panel.color,null);
assert.equal(a.l.w,0.5);assert.equal(a.l.a,0.25);assert.equal(a.color,old);
prefs.tiles=true;prefs.edges=true;prefs.tone=999;prefs.diagnostics=true;change();
assert.equal(a.color.alpha,0.45);
const n=logs.length;for(let i=0;i<20;i++)timer();assert.equal(logs.length,n);
tile.box=[0,0,393,852];panel.box=[0,0,393,852];timer();
assert.equal(tile.effect().style,7);assert.equal(tile.color,null);assert.equal(panel.color,null);
assert.equal(tile.l.w,0.5);assert.equal(panel.l.a,0.25);
const temp = new View(new Effect(Glass,'temp'));
list.push(temp);timer();temp.current=null;timer();
assert.equal(temp.current,null);assert.equal(temp.color,null);assert.equal(temp.l.a,0.25);list.pop();
b.setEffect_(Blur.effectWithStyle_(7));b.color=old;b.l.a=0.3;
list.splice(list.indexOf(b),1);
toggle(false);assert.equal(timer,null);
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
console.log('OK: switch, density, tone, rounded tiles, panel colors, outlines, status, restore and excluded views');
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
