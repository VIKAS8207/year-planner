import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAsync } from '../hooks.js';
import { Banner, Card, Chip, PageHeader } from '../components/ui.jsx';
import ImportFlow from '../components/ImportFlow.jsx';
import FolderPanel from '../components/FolderPanel.jsx';
import { useToast } from '../components/toast.jsx';
import { LockIcon } from '../components/icons.js';

const ONBOARDED = 'yr.onboarded';

function SamplerStep() {
  const health = useAsync(() => api.get('/usage/health'), []);
  const toast = useToast();
  const h = health.data;
  const enable = async () => { try { await api.put('/settings', { samplerEnabled: true }); setTimeout(health.reload, 800); } catch (e) { toast(e.message, 'error'); } };
  return (<>
    <p>The app can note which application is in front every 15 seconds, while it runs, to show where your time goes. macOS will ask permission to control “System Events”: allow it. Nothing is sent anywhere.</p>
    {h && !h.supported && <Banner kind="warn">This needs macOS. You can skip it.</Banner>}
    {h?.status === 'needs-permission' && <Banner>Permission was denied. <a href={h.fixUrl}>Open System Settings</a>, allow your terminal under Automation, then press Start again.</Banner>}
    {h?.status === 'ok' && <Chip tone="chip-ok">Tracking is working</Chip>}
    {h?.supported && h.status !== 'ok' && <button onClick={enable}>Start tracking</button>}
  </>);
}

function EngineStep() {
  const settings = useAsync(() => api.get('/settings'), []);
  const toast = useToast();
  const choose = async (provider) => { try { await api.put('/settings', { provider }); toast(`Engine set to ${provider}`, 'ok'); settings.reload(); } catch (e) { toast(e.message, 'error'); } };
  return (<>
    <p>Reflections and chat need an AI engine. Try the offline demo first, or add a cloud key later in Settings. Redaction is on by default.</p>
    <div className="row">
      {['demo', 'ollama', 'anthropic', 'openai'].map((p) => <button key={p} className={settings.data?.provider === p ? '' : 'ghost'} onClick={() => choose(p)}>{p === 'demo' ? 'Demo (offline)' : p[0].toUpperCase() + p.slice(1)}</button>)}
    </div>
  </>);
}

const STEPS = [
  { title: 'Your photos', privacy: 'Photos stay in their folder. Only if you later press “Recognize people” are small thumbnails sent to Google, and only after you confirm.', body: () => <FolderPanel /> },
  { title: 'Your music (optional)', privacy: 'Spotify files are read on this machine and stored locally.', body: () => <ImportFlow hint="Drop your Spotify StreamingHistory / Streaming_History_Audio files" /> },
  { title: 'Your searches (optional)', privacy: 'Google Takeout search history stays local. Narratives use topic counts only, after redaction.', body: () => <ImportFlow hint="Drop your Takeout “My Activity > Search” JSON" /> },
  { title: 'Screen time (optional)', privacy: 'Local only. Stop any time in Settings or Focus.', body: () => <SamplerStep /> },
  { title: 'AI engine', privacy: 'Nothing is sent until you press Generate or Ask.', body: () => <EngineStep /> },
];

// First-run wizard. Every step is skippable and everything here is also reachable from Import and Settings.
export default function Welcome() {
  const [step, setStep] = useState(0);
  const navigate = useNavigate();
  const finish = () => { localStorage.setItem(ONBOARDED, '1'); navigate('/'); };
  const { title, privacy, body } = STEPS[step];
  const last = step === STEPS.length - 1;
  return (
    <>
      <PageHeader title="Welcome" sub={`Step ${step + 1} of ${STEPS.length}: ${title}`}><button className="ghost" onClick={finish}>Skip setup</button></PageHeader>
      <div className="bar" role="progressbar" aria-label="Setup progress" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={step + 1}><i style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} /></div>
      <Card title={title}>
        <Banner kind="info"><LockIcon aria-hidden="true" size={16} /> {privacy}</Banner>
        {body()}
      </Card>
      <div className="row">
        <button className="ghost" disabled={step === 0} onClick={() => setStep(step - 1)}>Back</button>
        <button onClick={last ? finish : () => setStep(step + 1)}>{last ? 'Finish' : 'Next'}</button>
      </div>
    </>
  );
}
