// Single source of truth for the sidebar and the command palette. `icon` is a component from components/icons.js.
import { HomeIcon, MemoriesIcon, MusicIcon, FocusIcon, SearchesIcon, TimelineIcon, ReflectionsIcon, ChatIcon, BellIcon, ImportIcon, SettingsIcon } from './components/icons.js';

export const NAV = [
  { to: '/', label: 'Home', icon: HomeIcon },
  { to: '/memories', label: 'Memories', icon: MemoriesIcon },
  { to: '/music', label: 'Music', icon: MusicIcon },
  { to: '/focus', label: 'Focus', icon: FocusIcon },
  { to: '/searches', label: 'Searches', icon: SearchesIcon },
  { to: '/timeline', label: 'Timeline', icon: TimelineIcon },
  { to: '/reflections', label: 'Reflections', icon: ReflectionsIcon },
  { to: '/chat', label: 'Chat', icon: ChatIcon },
  { to: '/reminders', label: 'Reminders', icon: BellIcon },
  { to: '/import', label: 'Import', icon: ImportIcon },
  { to: '/settings', label: 'Settings', icon: SettingsIcon },
];
