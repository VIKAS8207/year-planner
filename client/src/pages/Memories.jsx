import { useState } from 'react';
import { PageHeader } from '../components/ui.jsx';
import FolderPanel from '../components/FolderPanel.jsx';
import Today from './memories/Today.jsx';
import Gallery from './memories/Gallery.jsx';
import People from './memories/People.jsx';

const TABS = ['On this day', 'Gallery', 'People', 'Folders'];

export default function Memories() {
  const [tab, setTab] = useState(TABS[0]);
  const [version, setVersion] = useState(0); // bumped when folders or people change, so other tabs refetch
  const bump = () => setVersion((v) => v + 1);
  return (
    <>
      <PageHeader title="Memories" sub="Photos, birthdays and journal entries from this day in earlier years." />
      <div className="tabs" role="tablist">{TABS.map((t) => <button key={t} role="tab" aria-selected={t === tab} className={t === tab ? 'on' : ''} onClick={() => setTab(t)}>{t}</button>)}</div>
      {tab === 'On this day' && <Today key={version} />}
      {tab === 'Gallery' && <Gallery version={version} />}
      {tab === 'People' && <People onChanged={bump} />}
      {tab === 'Folders' && <FolderPanel onChanged={bump} />}
    </>
  );
}
