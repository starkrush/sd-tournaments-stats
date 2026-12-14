const XLSX = require('./node_modules/xlsx'), parse = require('./parse.js'), fs = require('fs');
const wb = XLSX.read(fs.readFileSync(process.argv[2]), { type: 'buffer' });
const o = parse(XLSX, wb); o.updated = Date.now();
fs.writeFileSync(process.argv[3], JSON.stringify(o));
