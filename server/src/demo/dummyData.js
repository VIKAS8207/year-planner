// All dummy data for YearReflector lives here, one export per collection (at least 5 rows each).
// It is plain data: demo/seed.js is the only code that writes it to the database.
// Dates are relative to "today" so On this day, upcoming birthdays and overdue reminders always have something to show.

const DAY = 86_400_000;
const today = new Date();
const at = (date, hour = 9, minute = 0) => { const d = new Date(date); d.setHours(hour, minute, 0, 0); return d; };
export const daysAgo = (n, hour, minute) => at(today.getTime() - n * DAY, hour, minute);
export const daysFromNow = (n, hour, minute) => at(today.getTime() + n * DAY, hour, minute);
// Same calendar day, N years back (what the On this day feed looks for).
export const yearsAgo = (n, hour, minute) => { const d = new Date(today); d.setFullYear(d.getFullYear() - n); return at(d, hour, minute); };
const monthDay = (d) => `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// ---- Journal entries (Entry) -------------------------------------------------------------------
export const entries = [
  { title: 'Morning run', body: 'Ran 5 km before work. I want to make health my priority this year and today felt great. Slept well, energised all day.', tags: ['health'], timestamp: daysAgo(2, 7, 30) },
  { title: 'Long day', body: 'Back-to-back meetings until 8 pm again. I am exhausted and stressed. I keep saying I will protect my evenings but the calendar says otherwise.', tags: ['work', 'burnout'], timestamp: daysAgo(9, 21, 10) },
  { title: 'Dinner with Mom', body: 'Cooked dinner with Mom. Happy and grateful. We talked about the trip to Goa and she laughed more than she has in months.', tags: ['family'], timestamp: daysAgo(16, 20, 0) },
  { title: 'Side project', body: 'Finally shipped the first version of YearReflector. Proud of it. Spent the weekend deep in code and did not check email once.', tags: ['work', 'project'], timestamp: daysAgo(30, 18, 45) },
  { title: 'Skipped the gym', body: 'Skipped the gym for the third week in a row. Anxious about the quarter end. I said health was the goal, so why is this still happening?', tags: ['health', 'work'], timestamp: daysAgo(45, 22, 5) },
  { title: 'Weekend hike', body: 'Hiked with Priya and the group. Fresh air, no phone. Best day of the month, I felt calm and focused for the first time in weeks.', tags: ['health', 'friends'], timestamp: daysAgo(60, 17, 20) },
  { title: 'Planning the year', body: 'Wrote down three goals: exercise four times a week, read twelve books, finish the side project. Excited and a little scared.', tags: ['planning'], timestamp: daysAgo(100, 10, 0) },
  { title: 'Reading again', body: 'Finished a novel in two evenings. I forgot how good it feels to read instead of scrolling. Happy.', tags: ['reading'], timestamp: yearsAgo(1, 21, 30) },
];

// ---- Calendar events (CalEvent) ----------------------------------------------------------------
const ev = (summary, calendarName, start, hours, extra = {}) => ({ summary, calendarName, start, end: new Date(start.getTime() + hours * 3_600_000), allDay: false, attendees: [], location: '', description: '', ...extra });
export const events = [
  ev('Team standup', 'Work', daysAgo(1, 10, 0), 0.5, { attendees: ['team@mystore.com'] }),
  ev('Quarterly planning', 'Work', daysAgo(3, 14, 0), 3, { attendees: ['owner@mystore.com', 'ops@mystore.com'], location: 'Room 4' }),
  ev('Client call (APAC)', 'Work', daysAgo(5, 19, 30), 1.5, { attendees: ['client@example.com'] }),
  ev('Gym', 'Personal', daysAgo(7, 7, 0), 1),
  ev('Design review', 'Work', daysAgo(10, 16, 0), 2, { attendees: ['design@mystore.com'] }),
  ev('Late-night release', 'Work', daysAgo(14, 20, 30), 2.5),
  ev('Dentist', 'Personal', daysAgo(20, 11, 0), 1, { location: 'Smile Clinic' }),
  ev('Team offsite', 'Work', daysAgo(25, 9, 0), 8, { allDay: true }),
  ev('Dinner with Priya', 'Personal', yearsAgo(1, 19, 30), 2),
];

// ---- Music listens (Listening) -----------------------------------------------------------------
const listen = (daysBack, hour, track, artist, album, seconds) => ({ ts: daysAgo(daysBack, hour), track, artist, album, msPlayed: seconds * 1000, trackId: `spotify:track:${artist}-${track}`.toLowerCase().replace(/\W+/g, '') });
export const listens = [
  listen(1, 8, 'Midnight City', 'M83', "Hurry Up, We're Dreaming", 243),
  listen(1, 9, 'Intro', 'The xx', 'xx', 128),
  listen(2, 23, 'Pink + White', 'Frank Ocean', 'Blonde', 184),
  listen(2, 23, 'Nights', 'Frank Ocean', 'Blonde', 307),
  listen(3, 14, 'Genesis', 'Grimes', 'Visions', 12), // skipped
  listen(4, 1, 'Weightless', 'Marconi Union', 'Weightless', 480),
  listen(5, 18, 'Dreams', 'Fleetwood Mac', 'Rumours', 257),
  listen(6, 7, 'Heat Waves', 'Glass Animals', 'Dreamland', 238),
  listen(8, 22, 'Redbone', 'Childish Gambino', 'Awaken, My Love!', 327),
  listen(10, 0, 'Midnight City', 'M83', "Hurry Up, We're Dreaming", 243),
  listen(12, 13, 'Tadow', 'Masego', 'Lady Lady', 15), // skipped
  listen(15, 20, 'Self Control', 'Frank Ocean', 'Blonde', 249),
  listen(20, 6, 'Kids', 'MGMT', 'Oracular Spectacular', 302),
];

// ---- Search history (SearchQuery) --------------------------------------------------------------
const search = (daysBack, hour, q) => ({ q, ts: daysAgo(daysBack, hour) });
export const searches = [
  search(1, 23, 'how to sleep better'),
  search(2, 1, 'flight to goa'),
  search(3, 2, 'flight to goa'),
  search(4, 22, 'flight to goa'),
  search(5, 3, 'flight to goa'),
  search(6, 13, 'best running shoes for flat feet'),
  search(8, 10, 'react useEffect cleanup'),
  search(9, 11, 'mongodb aggregation $dateToString timezone'),
  search(12, 0, 'why am i always tired'),
  search(14, 15, 'healthy dinner ideas'),
  search(18, 9, 'gym near me'),
];

// ---- Screen-time sessions (UsageSession) -------------------------------------------------------
const session = (daysBack, hour, minutes, app, title) => { const start = daysAgo(daysBack, hour); return { app, title, start, end: new Date(start.getTime() + minutes * 60_000) }; };
export const usageSessions = [
  session(1, 9, 95, 'Code', 'yearreflector'),
  session(1, 11, 40, 'Slack', 'team'),
  session(1, 14, 60, 'Google Chrome', 'docs'),
  session(2, 10, 120, 'Code', 'yearreflector'),
  session(2, 13, 30, 'Mail', 'Inbox'),
  session(2, 21, 45, 'YouTube', 'Chrome'),
  session(3, 9, 75, 'Notion', 'Planning'),
  session(3, 15, 50, 'Code', 'server'),
  session(4, 23, 90, 'Instagram', 'Chrome'),
  session(5, 10, 110, 'Code', 'client'),
  session(5, 16, 35, 'Zoom', 'Client call'),
  session(6, 11, 65, 'Obsidian', 'journal'),
];

// ---- Photo folders and photos (PhotoFolder, Photo). Images are generated as small JPEGs with EXIF dates. ----
export const photoFolders = ['Goa trip', 'Family', 'Hikes', 'Work events', 'Screenshots'];
const photo = (folder, file, when, color, guessed = false) => ({ folder, file, takenAt: when, color, guessed });
export const photos = [
  photo('Goa trip', 'beach-sunset.jpg', yearsAgo(1, 18, 10), [240, 140, 80]),
  photo('Goa trip', 'beach-friends.jpg', yearsAgo(1, 12, 40), [70, 160, 200]),
  photo('Family', 'mom-birthday-cake.jpg', daysFromNow(3, 19, 0), [230, 90, 120]), // upcoming birthday album uses last year
  photo('Family', 'mom-garden.jpg', yearsAgo(2, 10, 15), [90, 170, 90]),
  photo('Family', 'dinner-at-home.jpg', daysAgo(16, 20, 15), [200, 150, 90]),
  photo('Hikes', 'ridge-view.jpg', daysAgo(60, 11, 0), [110, 130, 170]),
  photo('Hikes', 'group-summit.jpg', daysAgo(60, 13, 30), [150, 120, 190]),
  photo('Work events', 'offsite-whiteboard.jpg', daysAgo(25, 15, 0), [120, 120, 120]),
  photo('Work events', 'launch-party.jpg', daysAgo(30, 21, 0), [200, 80, 160]),
  photo('Screenshots', 'screenshot-no-date.jpg', daysAgo(4, 12, 0), [60, 60, 70], true), // no EXIF: date comes from the file
];

// ---- People, face tags and birthdays (Person, FaceTag, Birthday) -------------------------------
export const people = ['Mom', 'Priya', 'Arjun', 'Neha', 'Dad', 'Rohan'];
export const unnamedGroups = ['unknown#1', 'unknown#2']; // provisional clusters waiting to be named
// confirmed=false mimics Gemini's guess; true is the user's own tag.
export const faceTags = [
  { photo: 'mom-birthday-cake.jpg', person: 'Mom', confirmed: true, source: 'manual' },
  { photo: 'mom-garden.jpg', person: 'Mom', confirmed: true, source: 'manual' },
  { photo: 'dinner-at-home.jpg', person: 'Mom', confirmed: false, source: 'gemini' },
  { photo: 'beach-friends.jpg', person: 'Priya', confirmed: true, source: 'manual' },
  { photo: 'beach-friends.jpg', person: 'Arjun', confirmed: false, source: 'gemini' },
  { photo: 'group-summit.jpg', person: 'Priya', confirmed: true, source: 'manual' },
  { photo: 'group-summit.jpg', person: 'Neha', confirmed: false, source: 'gemini' },
  { photo: 'launch-party.jpg', person: 'Rohan', confirmed: true, source: 'manual' },
  { photo: 'offsite-whiteboard.jpg', person: 'unknown#1', confirmed: false, source: 'gemini' },
  { photo: 'ridge-view.jpg', person: 'unknown#2', confirmed: false, source: 'gemini' },
];
export const birthdays = [
  { personName: 'Mom', monthDay: monthDay(daysFromNow(3)), source: 'calendar' },
  { personName: 'Priya', monthDay: monthDay(daysFromNow(12)), source: 'calendar' },
  { personName: 'Arjun', monthDay: monthDay(daysFromNow(25)), source: 'manual' },
  { personName: 'Neha', monthDay: monthDay(daysFromNow(60)), source: 'manual' },
  { personName: 'Dad', monthDay: monthDay(daysFromNow(120)), source: 'calendar' },
  { personName: 'Rohan', monthDay: monthDay(daysFromNow(200)), source: 'manual' },
];

// ---- Reminders (Reminder) ----------------------------------------------------------------------
export const reminders = [
  { text: 'Buy a gift for Mom', dueAt: daysFromNow(2, 9), source: 'suggestion', link: { type: 'birthday', id: 'Mom' } },
  { text: 'Book flights to Goa', dueAt: daysFromNow(1, 10), source: 'suggestion', link: { type: 'search', id: 'flight to goa' } },
  { text: 'Call the dentist to reschedule', dueAt: daysAgo(1, 9) }, // overdue
  { text: 'Renew gym membership', dueAt: daysFromNow(7, 18) },
  { text: 'Send quarterly report', dueAt: daysFromNow(4, 12) },
  { text: 'Name the faces in the Hikes folder', dueAt: daysFromNow(5, 20), source: 'suggestion', link: { type: 'people', id: 'unnamed' } },
  { text: 'Back up the photo library', dueAt: daysAgo(8, 10), done: true, doneAt: daysAgo(8, 11) },
];

// ---- Reflections and chat (Reflection, ChatMsg). {E1} {E3} are replaced with real entry refs when seeded. ----
const reflection = (kind, label, contentMd, extra = {}) => ({ kind, label, theme: '', contentMd, provider: 'demo', model: 'dummy', warnings: ['Dummy reflection: written by hand for the demo, not by an AI.'], stripped: 0, ...extra });
export const reflections = [
  reflection('year', String(today.getFullYear()), `## Your year\nYou wrote that health was your priority [{E1}], yet calendar stats show many evenings in meetings [S].\n\n## What gave you energy\nHikes and cooking with family left you calm and happy [{E3}].`),
  reflection('month', `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`, `## This month\nLate meetings crowded out the gym [{E2}]. Search history shows repeated trip planning [S].`),
  reflection('quarter', `${today.getFullYear()}-Q${Math.floor(today.getMonth() / 3) + 1}`, `## This quarter\nYou shipped your side project [{E4}] while sleeping less [S].`),
  reflection('theme', 'health', `## Health\nGoals set in January [{E7}] and the entries since show a gap between intent and routine [{E5}].`, { theme: 'health' }),
  reflection('theme', 'family', `## Family\nDinners and the Goa plan appear in your happiest entries [{E3}].`, { theme: 'family' }),
];
export const chatMessages = [
  { role: 'user', content: 'When did I feel most energised?' },
  { role: 'assistant', content: 'After runs and hikes: your morning run [{E1}] and the weekend hike [{E6}] both describe calm, focused days.', citations: ['{E1}', '{E6}'] },
  { role: 'user', content: 'What was stressing me out?' },
  { role: 'assistant', content: 'Back-to-back meetings and quarter end [{E2}] [{E5}].', citations: ['{E2}', '{E5}'] },
  { role: 'user', content: 'Did I write about family?' },
  { role: 'assistant', content: 'Yes: dinner with Mom and the Goa trip [{E3}].', citations: ['{E3}'] },
];

// ---- Import history (ImportLog) ----------------------------------------------------------------
export const importLogs = [
  { kind: 'ics', name: 'calendar.ics', entryCount: 0, eventCount: events.length, listenCount: 0, searchCount: 0, skipped: 0, importedAt: daysAgo(40) },
  { kind: 'markdown', name: 'journal/', entryCount: entries.length, eventCount: 0, listenCount: 0, searchCount: 0, skipped: 1, importedAt: daysAgo(39) },
  { kind: 'spotify', name: 'Streaming_History_Audio_2026.json', entryCount: 0, eventCount: 0, listenCount: listens.length, searchCount: 0, skipped: 2, importedAt: daysAgo(20) },
  { kind: 'takeout', name: 'SearchHistory.json', entryCount: 0, eventCount: 0, listenCount: 0, searchCount: searches.length, skipped: 3, importedAt: daysAgo(10) },
  { kind: 'zip', name: 'everything.zip', entryCount: 3, eventCount: 2, listenCount: 4, searchCount: 5, skipped: 0, importedAt: daysAgo(2) },
];

// ---- Plans (Plan) ---------------------------------------------------------------------------------
const step = (text, why, dueAt, done = false, source = 'ai') => ({ text, why, dueAt, done, source });
const plan = (title, goal, status, steps, extra = {}) => ({ title, goal, status, steps, rangeStart: steps[0].dueAt, rangeEnd: steps.at(-1).dueAt, provider: 'demo', model: 'dummy', ...extra });
export const plans = [
  plan('A better week', 'plan a better week', 'active', [step('Block one no-meeting hour for focused work', 'Meetings average 7 h/week in your recent data [S].', daysFromNow(1, 9)), step('Keep one evening free of meetings', '18% of recent meetings started after 18:00 [S].', daysFromNow(3, 9)), step('Workout before the day fills up', 'Mornings are the easiest slots to protect [S].', daysFromNow(4, 9)), step('Write a short journal entry', 'You wrote 15 entries in 90 days [S].', daysFromNow(6, 9), true), step('Review this plan', 'A weekly check-in keeps it realistic [S].', daysFromNow(7, 9))]),
  plan('Stop staying up late', 'help me stop staying up late', 'draft', [step('No screens after 23:00', '12% of your searches happen after midnight [S].', daysFromNow(2, 22)), step('Set a wind-down alarm', 'Late-night listening shows up in your music stats [S].', daysFromNow(2, 21)), step('Move tomorrow\'s first meeting later', 'Late nights follow late-evening meetings [S].', daysFromNow(5, 9)), step('Check how the week went', 'Close the loop on the plan [S].', daysFromNow(9, 9)), step('Plan the weekend sleep-in', 'Protect rest after a busy week [S].', daysFromNow(10, 9), false, 'manual')]),
  plan('Goa trip prep', 'plan the trip to goa', 'active', [step('Book flights', 'You searched "flight to goa" five times [S].', daysFromNow(1, 10)), step('Book the hotel', 'Flights come first, then rooms [S].', daysFromNow(2, 10)), step('Share the itinerary with Mom', 'Mom is in your trip entries [E3].', daysFromNow(8, 18), false, 'manual'), step('Pack and print tickets', 'Do it two days before [S].', daysFromNow(14, 18)), step('Set out-of-office', 'Protect the time off [S].', daysFromNow(15, 17))]),
  plan('Read twelve books', 'plan to read more', 'done', [step('Pick the next book', 'You loved reading again [E8].', daysAgo(20, 9), true), step('Read 20 pages a night', 'Evenings are free on non-meeting days [S].', daysAgo(15, 21), true), step('Finish chapter 3', 'Keep the streak [S].', daysAgo(10, 21), true), step('Log it in your journal', 'Journalling helps you remember [S].', daysAgo(8, 21), true), step('Choose the next one', 'Keep going [S].', daysAgo(5, 21), true)]),
  plan('Quarter-end calm', 'plan a calm quarter end', 'active', [step('Clear the inbox on Monday', 'Quarter end made you anxious [E5].', daysFromNow(2, 9)), step('Send the quarterly report', 'It is due this week [S].', daysFromNow(4, 12)), step('Take a hike with friends', 'Your best day of the month was a hike [E6].', daysFromNow(6, 10), false, 'manual'), step('Retro with the team', 'Review what worked [S].', daysFromNow(9, 15)), step('Take a day off', 'Recover after the push [S].', daysFromNow(12, 9))]),
];
