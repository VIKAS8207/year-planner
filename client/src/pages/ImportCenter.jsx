import { api, fmtDate } from '../api.js';
import { useAsync } from '../hooks.js';
import { useToast } from '../components/toast.jsx';
import { Async, Card, EmptyState, PageHeader } from '../components/ui.jsx';
import ImportFlow from '../components/ImportFlow.jsx';
import FolderPanel from '../components/FolderPanel.jsx';

export default function ImportCenter() {
  const history = useAsync(() => api.get('/imports'), []);
  const toast = useToast();
  const demo = async () => {
    try {
      const { imported } = await api.post('/demo');
      toast(`Demo year loaded: ${imported.entries} entries, ${imported.events} events, ${imported.listens} listens, ${imported.searches} searches, ${imported.photos ?? 0} photos`, 'ok');
      history.reload();
    } catch (e) { toast(e.message, 'error'); }
  };

  const dummy = async () => {
    try {
      const { counts } = await api.post('/dummy');
      toast(`Dummy data loaded: ${Object.entries(counts).map(([k, n]) => `${n} ${k}`).join(', ')}`, 'ok');
      history.reload();
    } catch (e) { toast(e.message, 'error'); }
  };

  return (
    <>
      <PageHeader title="Import" sub="Drop anything: calendar (.ics), notes (.md/.txt), Day One, Spotify streaming history, Google Takeout search activity, or a .zip of those. Each file is recognised automatically, and re-importing is safe.">
        <div className="row"><button className="ghost" onClick={dummy}>Load dummy data</button><button className="ghost" onClick={demo}>Load demo year</button></div>
      </PageHeader>
      <ImportFlow onImported={history.reload} />
      <h2>Photos</h2>
      <FolderPanel />
      <h2>Past imports</h2>
      <Async state={history} isEmpty={(h) => !h.length} empty={<EmptyState title="No imports yet" />}>
        {(rows) => (
          <Card><table><caption className="sr-only">Past imports</caption><thead><tr><th scope="col">When</th><th scope="col">Source</th><th scope="col">Type</th><th scope="col">Entries</th><th scope="col">Events</th><th scope="col">Listens</th><th scope="col">Searches</th><th scope="col">Skipped</th></tr></thead>
            <tbody>{rows.map((h) => <tr key={h._id}><td>{fmtDate(h.importedAt)}</td><td>{h.name}</td><td>{h.kind}</td><td>{h.entryCount}</td><td>{h.eventCount}</td><td>{h.listenCount ?? 0}</td><td>{h.searchCount ?? 0}</td><td>{h.skipped}</td></tr>)}</tbody></table></Card>
        )}
      </Async>
    </>
  );
}
