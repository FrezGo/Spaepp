// Läuft der Container als root (z. B. "user: 0:0" in älteren Dockge-Stacks), übergeben wir den
// data-Ordner an den normalen Benutzer "node" (uid/gid 1000) und geben die root-Rechte ab, bevor
// irgendeine Datei geöffnet wird. So hätte ein Angreifer selbst bei einer Lücke keine root-Rechte.
// Klappt das Übergeben nicht (z. B. wegen TrueNAS-Berechtigungen), läuft alles wie bisher weiter.
import { chownSync, lstatSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

function chownTree(path, uid, gid) {
  try {
    if (lstatSync(path).isSymbolicLink()) return;
    chownSync(path, uid, gid);
    if (!lstatSync(path).isDirectory()) return;
    for (const name of readdirSync(path)) chownTree(join(path, name), uid, gid);
  } catch (err) {
    // Datei inzwischen weg (z. B. SQLite-Hilfsdatei, der andere Container räumt gerade auf): egal
    if (err.code !== 'ENOENT') throw err;
  }
}

export function dropRoot({ dataDir = '/data', uid = 1000, gid = 1000, log = console.warn } = {}) {
  if (typeof process.getuid !== 'function' || process.getuid() !== 0) return false;
  if (process.env.SPAEPP_KEEP_ROOT === '1') return false;
  try {
    mkdirSync(dataDir, { recursive: true });
    chownTree(dataDir, uid, gid);
    process.setgroups([gid]);
    process.setgid(gid);
    process.setuid(uid);
    return true;
  } catch (err) {
    log(`WARNUNG: konnte root-Rechte nicht abgeben (${err.message}), laufe weiter als root.`);
    return false;
  }
}
