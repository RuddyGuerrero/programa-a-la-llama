// Encrypts the teacher solutions into admin-data.js (AES-256-GCM, key from PBKDF2-SHA256).
// Usage: ADMIN_PASSWORD=... node tools/build-admin.js path/to/soluciones.md
// The solutions file and the password never go into the repository.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ITER = 310000;
const password = process.env.ADMIN_PASSWORD;
const mdPath = process.argv[2];
if (!password || !mdPath) {
  console.error('Usage: ADMIN_PASSWORD=... node tools/build-admin.js <solutions.md>');
  process.exit(1);
}

const md = fs.readFileSync(mdPath, 'utf8').replace(/\r/g, '');
const sols = [...md.matchAll(/^## \d+\. (.+)\n\n```\n([\s\S]*?)\n```/gm)].map(m => ({ name: m[1], code: m[2] }));
if (!sols.length) {
  console.error('No solutions found in ' + mdPath);
  process.exit(1);
}

const salt = crypto.randomBytes(16);
const iv = crypto.randomBytes(12);
const key = crypto.pbkdf2Sync(password, salt, ITER, 32, 'sha256');
const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
const plain = Buffer.from(JSON.stringify({ sols }), 'utf8');
const ct = Buffer.concat([cipher.update(plain), cipher.final(), cipher.getAuthTag()]);

const out = `window.ADMIN_DATA = ${JSON.stringify({ v: 1, iter: ITER, salt: salt.toString('base64'), iv: iv.toString('base64'), ct: ct.toString('base64') })};\n`;
fs.writeFileSync(path.join(__dirname, '..', 'admin-data.js'), out);
console.log(`admin-data.js written with ${sols.length} solutions`);
