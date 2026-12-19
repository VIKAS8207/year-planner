import { IS_MAC, osascript } from '../lib/osascript.js';

// One-way, best-effort: create the reminder in Apple Reminders. Due time is passed as seconds from
// now, so there is no locale-dependent date parsing.
export async function mirrorToApple(reminder, now = Date.now()) {
  if (!IS_MAC) throw Object.assign(new Error('Apple Reminders is only available on macOS'), { status: 400 });
  const seconds = String(Math.round((reminder.dueAt - now) / 1000));
  await osascript([
    'on run argv',
    'set due to (current date) + ((item 2 of argv) as integer)',
    'tell application "Reminders" to make new reminder with properties {name:(item 1 of argv), due date:due}',
    'end run',
  ], [reminder.text, seconds]).catch((e) => {
    throw Object.assign(new Error(`Could not reach Apple Reminders (${/not authorized|-1743/.test(e.message) ? 'allow Automation in System Settings' : e.message})`), { status: 502 });
  });
}
