const fs = require('fs');
const path = require('path');

const csvPath = path.join(__dirname, '..', 'public', 'data', 'TA2.csv');
const outPath = path.join(__dirname, '..', 'public', 'data', 'ta2_dictionary.json');

if (!fs.existsSync(csvPath)) {
  console.error('TA2.csv not found at', csvPath);
  process.exit(1);
}

const content = fs.readFileSync(csvPath, 'utf8');
const lines = content.split(/\r?\n/);
const lookup = {};

for (let i = 1; i < lines.length; i++) {
  let line = lines[i].trim();
  if (!line) continue;
  if (line.startsWith('"') && line.endsWith('"')) {
    line = line.substring(1, line.length - 1);
  }
  const parts = line.split(';');
  if (parts.length >= 3) {
    const id = (parts[0] || '').trim();
    const en = (parts[1] || '').trim();
    const la = (parts[2] || '').trim();
    const fr = (parts[3] || '').trim();
    const es = (parts[4] || '').trim();
    const pt = (parts[5] || '').trim();
    const it = (parts[6] || '').trim();

    const entry = { id, en, la, fr, es, pt, it };

    if (en) {
      lookup[en.toLowerCase()] = entry;
      // also clean dots and parens
      const cleanEn = en.replace(/\.[lr]$/i, '').replace(/[()]/g, '').trim().toLowerCase();
      if (!lookup[cleanEn]) lookup[cleanEn] = entry;
    }
    if (la) {
      lookup[la.toLowerCase()] = entry;
      const cleanLa = la.replace(/\.[lr]$/i, '').replace(/[()]/g, '').trim().toLowerCase();
      if (!lookup[cleanLa]) lookup[cleanLa] = entry;
    }
  }
}

fs.writeFileSync(outPath, JSON.stringify(lookup));
console.log('Successfully generated ta2_dictionary.json with', Object.keys(lookup).length, 'entries.');
