// Build the two JSON files served by GitHub Raw. No dependencies.
const fs = require('node:fs');
const crypto = require('node:crypto');
const {prefs, ...meta} = require('./package.json');
const script = fs.readFileSync('Matte18.js', 'utf8');
const file = 'Matte18-' + meta.version + '.json';
const body = JSON.stringify({...meta, prefs, script}, null, 2) + '\n';
const sha256 = crypto.createHash('sha256').update(body).digest('hex');
const icon = 'icon.png';
const repo = {
  name: 'Matte18',
  description: 'Адаптивные материалы для SpringBoard',
  icon,
  packages: [{...meta, file, sha256, icon}]
};
fs.writeFileSync(file, body);
fs.writeFileSync('repo.json', JSON.stringify(repo, null, 2) + '\n');

// Keep a second, self-contained index for readers that cannot fetch relative files.
const iconData = fs.readFileSync(icon).toString('base64');
const inline = {
  name: repo.name, description: repo.description, iconData,
  packages: [{...JSON.parse(body), iconData}]
};
fs.writeFileSync('matte.json', JSON.stringify(inline, null, 2) + '\n');
