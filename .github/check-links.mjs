// CI only: register a stand-in for the Claude app, open a session link the way
// the office does, and check that the link arrives intact.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { openLink } from '../lib/platform.mjs';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'links-')), got = path.join(dir, 'got.txt'), app = path.join(dir, 'app.cjs');
const link = 'claude://claude.ai/epitaxy/local_aaaaaaaa-2222-4333-8444-555555555555';
fs.writeFileSync(app, `require('fs').writeFileSync(${JSON.stringify(got)}, process.argv[2] || '')`);
if (process.platform === 'win32') {
  const key = 'HKCU\\Software\\Classes\\claude', reg = (...a) => execFileSync('reg', ['add', ...a, '/f']);
  reg(key, '/ve', '/d', 'URL:claude'); reg(key, '/v', 'URL Protocol', '/d', '');
  reg(key + '\\shell\\open\\command', '/ve', '/d', `"${process.execPath}" "${app}" "%1"`);
} else {
  const apps = path.join(os.homedir(), '.local/share/applications'); fs.mkdirSync(apps, { recursive: true });
  fs.writeFileSync(path.join(apps, 'claude-test.desktop'), `[Desktop Entry]\nType=Application\nName=Claude test\nExec=${process.execPath} ${app} %u\nMimeType=x-scheme-handler/claude;\n`);
  execFileSync('xdg-mime', ['default', 'claude-test.desktop', 'x-scheme-handler/claude']);
}
await openLink(link);
for (let i = 0; i < 100 && !fs.existsSync(got); i++) await new Promise(r => setTimeout(r, 100));
const arrived = fs.existsSync(got) ? fs.readFileSync(got, 'utf8') : '(nothing)';
console.log('sent    ', link); console.log('arrived ', arrived);
process.exit(arrived.replace(/\/$/, '') === link ? 0 : 1);
