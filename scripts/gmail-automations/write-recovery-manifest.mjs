// Writes a hand-built Portal handoff manifest (workflow input
// `portal_manifest`) into PORTAL_HANDOFF_DIR so submit-one can submit a PO
// whose original handoff expired or was read wrongly, while keeping its
// already-assigned invoice number and Gmail thread. Build the manifest with
// buildPortalManifest() from lib/portal-manifest.mjs.
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { validatePortalManifest } from './lib/portal-manifest.mjs';

const raw = process.env.PORTAL_MANIFEST ?? '';
const directory = process.env.PORTAL_HANDOFF_DIR;
if (!raw.trim()) throw new Error('PORTAL_MANIFEST is empty');
if (!directory) throw new Error('PORTAL_HANDOFF_DIR is required');
const manifest = validatePortalManifest(JSON.parse(raw));
await mkdir(directory, { recursive: true });
// The recovery manifest replaces any downloaded handoff for the same PO (for
// example the misread original fetched via portal_run_id); otherwise submit-one
// finds two manifests for the PO and refuses to run.
for (const file of (await readdir(directory)).filter((name) => name.endsWith('.json'))) {
  const existing = JSON.parse(await readFile(join(directory, file), 'utf8'));
  if (existing?.po === manifest.po) {
    await rm(join(directory, file));
    console.log(`Replaced downloaded handoff ${file} for PO ${manifest.po}.`);
  }
}
await writeFile(join(directory, `${manifest.po}-recovery.json`), `${JSON.stringify(manifest, null, 2)}\n`, { flag: 'wx' });
console.log(`Recovery handoff written for PO ${manifest.po}: INV ${manifest.invoiceId}, ${manifest.expectedCartonCount} cartons, dispatch ${manifest.dispatchDate || '(blank)'}.`);
