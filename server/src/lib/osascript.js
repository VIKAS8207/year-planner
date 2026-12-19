import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);
export const IS_MAC = process.platform === 'darwin';

// Runs AppleScript lines. User text goes in `args` (read via `argv`), never into the script, so it cannot inject code.
export async function osascript(lines, args = []) {
  const { stdout } = await run('osascript', [...lines.flatMap((l) => ['-e', l]), ...(args.length ? ['--', ...args] : [])], { timeout: 5000 });
  return stdout.trim();
}
