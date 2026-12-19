import { osascript } from '../lib/osascript.js';

export const PERMISSION_FIX_URL = 'x-apple.systempreferences:com.apple.preference.security?Privacy_Automation';

const SCRIPT = [
  'tell application "System Events"',
  'set p to first application process whose frontmost is true',
  'set winTitle to ""',
  'try',
  'set winTitle to name of front window of p', // needs Accessibility; silently empty without it
  'end try',
  'return (name of p) & "||" & winTitle',
  'end tell',
];

export class PermissionError extends Error {}

// Frontmost app (and window title when permitted). Throws PermissionError when Automation is denied.
export async function readFrontmost() {
  try {
    const [app, title = ''] = (await osascript(SCRIPT)).split('||');
    return { app, title };
  } catch (e) {
    if (/-1743|not authorized|not allowed/i.test(`${e.stderr || ''}${e.message}`)) throw new PermissionError('macOS Automation permission denied');
    throw e;
  }
}
