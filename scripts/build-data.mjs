import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchFreshComps } from '../lib/tftactics.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_FILE = path.join(__dirname, '..', 'public', 'data', 'comps.json');

const data = await fetchFreshComps();
await fs.mkdir(path.dirname(OUT_FILE), { recursive: true });
const json = JSON.stringify(data);
await fs.writeFile(OUT_FILE, json, 'utf8');

const kb = (Buffer.byteLength(json, 'utf8') / 1024).toFixed(1);
console.log(
  `Synced Set ${data.meta.set} (${data.meta.patch}) [${data.meta.sources.join(' + ')}] — ` +
    `${data.comps.length} comps (${data.meta.matchedComps} with live MetaTFT stats, ${data.meta.emergingComps} emerging), ` +
    `${Object.keys(data.champions).length} champs, ${Object.keys(data.items).length} items, ` +
    `${data.augments.length} augments, ${data.encounters.length} encounters -> public/data/comps.json (${kb} KB)`
);
