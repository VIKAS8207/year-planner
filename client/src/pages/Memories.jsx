import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageHeader, Tabs } from '../components/ui.jsx';
import FolderPanel from '../components/FolderPanel.jsx';
import Today from './memories/Today.jsx';
import Gallery from './memories/Gallery.jsx';
import People from './memories/People.jsx';

const TABS = ['On this day', 'Gallery', 'People', 'Folders'];

export default function Memories() {
  const [params] = useSearchParams();
  const [tab, setTab] = useState(TABS.includes(params.get('tab')) ? params.get('tab') : TABS[0]); // deep links can open the Gallery directly
  const [version, setVersion] = useState(0); // bumped when folders or people change, so other tabs refetch
  const bump = () => setVersion((v) => v + 1);
  return (
    <>
      <PageHeader title="Memories" sub="Photos, birthdays and journal entries from this day in earlier years." />
      <Tabs label="Memories sections" items={TABS} value={tab} onChange={setTab} />
      {tab === 'On this day' && <Today key={version} />}
      {tab === 'Gallery' && <Gallery version={version} />}
      {tab === 'People' && <People onChanged={bump} />}
      {tab === 'Folders' && <FolderPanel onChanged={bump} />}
    </>
  );
}
