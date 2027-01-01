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
class View {
  constructor(effect) {this.current=effect; this.writes=0;}
  effect() {return this.current;}
  setEffect_(e) {this.current=new Effect(e.type,e.style); this.writes++;}
}
class Table extends Map {
  setObject_forKey_(value,key) {this.set(key,value);}
  objectForKey_(key) {return this.get(key);}
  keyEnumerator() {return {allObjects:()=>Array.from(this.keys())};}
  removeAllObjects() {this.clear();}
  removeObjectForKey_(key) {this.delete(key);}
}
const classes = {UIGlassEffect:Glass, UIBlurEffect:Blur, NSMapTable:{weakToStrongObjectsMapTable:()=>new Table()}};
let thick=false, toggle, change, timer, warn;
const a=new View(new Effect(Glass,'a')), b=new View(new Effect(Glass,'b'));
const ordinary=new View(Blur.effectWithStyle_(7)), empty=new View(null), container=new View(new Effect({},0));
const list=[ordinary,empty,container];
const logs=[];
const api={
  cls:name=>classes[name], views:name=>{assert.equal(name,'UIVisualEffectView');return list;},
  pref:key=>{assert.equal(key,'thick');return thick;}, onSwitch:f=>toggle=f, onPrefs:f=>change=f,
  every:(s,f)=>{assert.ok(!timer);timer=f;return ()=>{timer=null;};}, after:(s,f)=>warn=f,
  log:line=>logs.push(line)
};
vm.runInNewContext(body.script,api);
warn(); assert.match(logs[0],/пока нет/);
list.push(a,b);timer();timer();
assert.equal(a.effect().style,8);assert.equal(a.writes,1);
thick=true;change();assert.equal(a.effect().style,9);
assert.equal(b.effect().style,9);
b.setEffect_(Blur.effectWithStyle_(7));
list.pop();
toggle(false);assert.equal(timer,null);
assert.equal(a.effect().style,'a');assert.equal(b.effect().style,7);
change();assert.equal(timer,null);
toggle(true);assert.equal(a.effect().style,9);
a.setEffect_(new Effect(Glass,'new'));timer();
list.pop();toggle(false);assert.equal(a.effect().style,'new');
for (const item of [ordinary,empty,container]) assert.equal(item.writes,0);
vm.runInNewContext(body.script,{...api,cls:()=>null});assert.equal(timer,null);
assert.ok(!logs.some(text=>text.includes('не удалось')));
console.log('OK: metadata, integrity, adaptive styles, new and reused views, restore, opt-out, unsupported runtime');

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
