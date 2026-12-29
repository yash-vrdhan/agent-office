// Everything that differs between macOS, Windows and Linux lives here.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

// Where Claude Code and the Claude desktop app keep their files.
export function locations({ platform = process.platform, env = process.env, home = os.homedir() } = {}) {
  const p = platform === 'win32' ? path.win32 : path.posix;
  const claude = env.CLAUDE_CONFIG_DIR || p.join(home, '.claude');
  let app;
  if (platform === 'darwin') app = [p.join(home, 'Library', 'Application Support', 'Claude')];
  else if (platform === 'win32') {
    app = [p.join(env.APPDATA || p.join(home, 'AppData', 'Roaming'), 'Claude')];
    // Store-style installs keep a redirected copy of AppData inside their own package folder.
    const packages = p.join(env.LOCALAPPDATA || p.join(home, 'AppData', 'Local'), 'Packages');
    try { for (const d of fs.readdirSync(packages)) if (/^Claude_/i.test(d)) app.push(p.join(packages, d, 'LocalCache', 'Roaming', 'Claude')); } catch { /* not a Store install */ }
  } else app = [p.join(env.XDG_CONFIG_HOME || p.join(home, '.config'), 'Claude')];
  return {
    registry: p.join(claude, 'sessions'), projects: p.join(claude, 'projects'),
    desktop: app.map(d => p.join(d, 'claude-code-sessions')),
    own: env.AGENT_OFFICE_HOME || p.join(home, '.agent-office'),
  };
}

// The system's own "open this link" command. No shell is involved, so nothing in a link can run.
export function opener(url, platform = process.platform) {
  if (platform === 'darwin') return ['/usr/bin/open', [url]];
  if (platform === 'win32') return ['rundll32.exe', ['url.dll,FileProtocolHandler', url]];
  return ['xdg-open', [url]];
}

export function openLink(url) {
  if (!/^(http:\/\/127\.0\.0\.1:\d+|claude:\/\/claude\.ai\/epitaxy\/local_[0-9a-f-]{36})$/.test(url)) return Promise.reject(new Error('Unexpected link'));
  const [cmd, args] = opener(url);
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: 'ignore', detached: process.platform === 'linux', windowsHide: true });
    // Some Linux openers stay alive as long as the app does; that counts as opened.
    const enough = setTimeout(resolve, 2500);
    child.on('error', e => { clearTimeout(enough); reject(e); });
    child.on('exit', code => { clearTimeout(enough); code ? reject(new Error(`${cmd} exited with ${code}`)) : resolve(); });
    child.unref();
  });
}

// A command the user can paste to pick a terminal session back up.
export function resumeCommand(cwd, id, platform = process.platform) {
  return platform === 'win32' // PowerShell, the default Windows terminal
    ? `cd '${cwd.replaceAll("'", "''")}'; claude --resume ${id}`
    : `cd '${cwd.replaceAll("'", `'\\''`)}' && claude --resume ${id}`;
}
