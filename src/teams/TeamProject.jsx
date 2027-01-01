import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import CodeEditor from '../components/CodeEditor/main';
import Review from './Review';
import { program } from './program';
import { client, describe } from './client';

const tabs = { code:'Code', discussion:'Discussion', pull:'Pull requests', issue:'Issues',
  history:'History', people:'Contributors', settings:'Settings' };
const roles = { reader:'Reader', reviewer:'Reviewer', editor:'Contributor', maintainer:'Maintainer' };
const options = Object.entries(roles).map(([k,v]) => <option key={k} value={k}>{v}</option>);

function People({ team, act, id }) {
  const owner = team.role === 'owner';
  return <section className="team-box team-stack">
    <h2>Project access</h2>
    {owner && <p>Invite and remove contributors from Manage contributors on the <Link to={'/project/' + id}>original project</Link>.</p>}
    {team.people.map(p =>
      <div key={p.member_id} className="team-row team-item">
        <strong>@{p.handle}</strong>
        <div className="push team-row">
          {owner && p.role !== 'owner' ?
            <select aria-label={'Role for ' + p.handle} value={p.role}
              onChange={e => act({ action:'role', member:p.member_id, role:e.target.value })}>{options}</select> :
            <span>{roles[p.role] || 'Owner'}</span>}
        </div>
      </div>)}
    <p>Readers can inspect all branches. Reviewers can participate in discussions and reviews. Contributors can also create branches. Maintainers can merge changes.</p>
  </section>;
}

export default function TeamProject({ id, title }) {
  const location = useLocation();
  const [team,setTeam] = useState(null);
  const [branchId,setBranch] = useState(null);
  const [tab,setTab] = useState('code');
  const [working,setWorking] = useState(null);
  const [detail,setDetail] = useState(null);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const [status,setStatus] = useState('');
  const dirty = useRef(false);
  const onDirty = useCallback(value => { dirty.current = value; }, []);
  const main = team?.branches?.[0];
  const branch = team?.branches?.find(b => b.id === branchId) ?? main;
  const writable = branch?.writable;
  const canBranch = ['owner','maintainer','editor','guest'].includes(team?.role);
  const canPull = writable && branch?.creator === team?.member && branch?.fork_point !== branch?.head_revision_id &&
    !team?.threads.some(t => t.branch_id === branch?.id && t.status === 'open');
  const [past,setPast] = useState(null);

  useEffect(() => {
    let active = true;
    async function start() {
      const api = await client();
      const current = await api.teams.overview(id);
      if (!current.enabled) {
        if (active) setTeam(current);
        return;
      }
      const tid = new URLSearchParams(location.search).get('thread');
      const selected = tid ? await api.teams.thread(id,tid) : null;
      const head = current.branches[0].head_revision_id;
      const doc = head ? await api.teams.revision(id,head) : null;
      if (!active) return;
      setTeam(current);
      if (selected) { setDetail(selected); setTab(selected.thread.kind); }
      if (doc) setWorking(program(doc));
    }
    start().catch(e => { if (active) setError(describe(e)); });
    return () => { active = false; };
  }, [id,location.search]);

  function leave() {
    return !dirty.current || window.confirm('Discard uncommitted edits?');
  }
  async function run(task) {
    if (busy) return false;
    setBusy(true);
    setError('');
    setStatus('');
    try {
      const api = await client();
      await task(api);
      return true;
    } catch (e) { setError(describe(e)); return false; }
    finally { setBusy(false); }
  }
  async function load(api,nextTab,bid,tid) {
    const current = await api.teams.overview(id);
    const selected = current.branches.find(b => b.id === bid) || current.branches[0];
    const thread = tid ? await api.teams.thread(id,tid) : null;
    const rev = nextTab === 'code' && selected.head_revision_id
      ? await api.teams.revision(id,selected.head_revision_id) : null;
    setWorking(rev ? program(rev) : null);
    setTeam(current);
    setBranch(selected.id);
    setPast(null);
    setDetail(thread);
    setTab(nextTab);
  }
  function go(nextTab,bid=branch.id,tid) {
    if (leave()) run(api => load(api,nextTab,bid,tid));
  }
  function act(data) {
    if (data.action !== 'resolve' && !leave()) return false;
    return run(async api => {
      const result = await api.teams.action(id,data);
      if (!team.published && (data.action === 'merge' || (data.action === 'restore' && data.branch === main.id))) {
        await api.projects.refreshSharedCopy(id);
      }
      if (data.action === 'enable') return load(api,'code');
      if (data.action === 'branch') return load(api,'code',result.id);
      if (data.action === 'restore') return load(api,'code',branch.id);
      if (data.action === 'merge') {
        await load(api,'code',main.id);
        setStatus('Merged into main.');
        return;
      }
      const tid = ['pull','issue','discussion'].includes(data.action) ? result.id : detail?.thread.id;
      await load(api,tab,branch.id,tid);
    });
  }
  function save(code,message) {
    return run(async api => {
      const result = await api.projects.save({
        projectId:id, branch:branch.id, expectedHead:branch.head_revision_id, code, message,
      });
      if (!team.published && branch.id === main.id) await api.projects.refreshSharedCopy(id);
      // Keep the editor mounted so edits made during the request survive.
      setTeam(prev => ({ ...prev, branches:prev.branches.map(b =>
        b.id === branch.id ? { ...b, head_revision_id:result.revisionId } : b) }));
      setStatus('Committed ' + result.revisionId.slice(0,8) + ' on ' + branch.name);
    });
  }

  if (!team) return error ? <p role="alert">{error}</p> : <p>Opening project…</p>;
  if (!team.enabled) return <section className="team-box team-stack">
    <h2>{title}</h2>
    {error && <p role="alert">{error}</p>}
    {team.role === 'owner' ? <>
      <p>Start version history from the last saved program. Existing contributors can create branches and propose changes. Changes merged into main update the original program.</p>
      <button className="button-primary" disabled={busy} onClick={() => act({ action:'enable' })}>Enable collaboration</button>
    </> : <p>The owner has not enabled collaboration for this program yet.</p>}
  </section>;
  const threads = team.threads.filter(t => t.kind === tab);
  return <fieldset className="team-stack team-project" disabled={busy}>
    <div className="team-row">
      <h2>{title || 'Untitled'}</h2>
      <small>{roles[team.role] || (team.role === 'guest' ? 'Guest' : 'Owner')} · {team.shared ? 'Open to signed-in users with the link' : 'Private'}</small>
      <button className="push" onClick={() => go(tab,branch.id,detail?.thread.id)}>Refresh</button>
    </div>
    <nav className="team-row team-tabs" aria-label="Project">
      {Object.entries(tabs).map(([k,label]) => <button key={k} aria-pressed={tab === k}
        onClick={() => go(k)}>{label}{['pull','issue'].includes(k) &&
          <span>{team.threads.filter(t => t.kind === k && t.status === 'open').length}</span>}</button>)}
    </nav>
    {error && <p role="alert">{error}</p>}
    {status && <p role="status">{status}</p>}
    {['code','history','pull'].includes(tab) && !detail && <div className="team-row">
      <select value={branch.id} aria-label="Branch" onChange={e => go(tab,e.target.value)}>
        {team.branches.map(b => <option value={b.id} key={b.id}>{b.name}{b.archived && ' (merged)'}</option>)}
      </select>
      <code>{branch.head_revision_id?.slice(0,8)}</code>
      {tab === 'code' && canBranch && main.head_revision_id && <form className="team-row push" onSubmit={e => {
        e.preventDefault();
        act({ action:'branch', name:new FormData(e.currentTarget).get('name'), expectedHead:main.head_revision_id });
      }}>
        <input name="name" placeholder="Branch name" aria-label="Branch name" required maxLength={80} />
        <button>Branch from main</button>
        {canPull && <button type="button" className="button-primary" onClick={() => go('pull')}>Open pull request</button>}
      </form>}
    </div>}
    {tab === 'code' && (working ? <CodeEditor key={branch.id} project={{ ...working, title }}
      collaboration={{ canWrite:writable, busy, onDirty:writable ? onDirty : null, save }} /> : <p>No commits yet.</p>)}
    {tab === 'people' && <People id={id} team={team} act={act} />}
    {tab === 'people' && team.activity.length > 0 && <section className="team-box">
      <h3>Recent feedback</h3>
      {team.activity.map((event,index) => {
        const thread = team.threads.find(t => t.id === event.thread_id);
        return thread && <div key={index} className="team-item team-row">
          <strong>@{event.handle}</strong>
          <span>{event.decision === 'approve' ? 'approved' : event.decision === 'changes' ? 'requested changes to' : 'commented on'}</span>
          <button onClick={() => go(thread.kind,branch.id,thread.id)}>{thread.title}</button>
          <small>{new Date(event.created_at).toLocaleString()}</small>
        </div>;
      })}
    </section>}
    {tab === 'settings' && <section className="team-box team-stack">
      <h3>Contributions by link</h3>
      <p>For published programs, anyone signed in with the collaboration link can read every branch, commit, discussion and contributor name, make a spin-off, and propose changes. Only team members with review access can approve them. Turning this off cannot recall existing copies.</p>
      <label><input type="checkbox" checked={team.shared} disabled={team.role !== 'owner' || !team.published}
        onChange={e => {
          if (!e.target.checked || window.confirm('Share every branch, revision and conversation with signed-in visitors?'))
            act({ action:'sharing', enabled:e.target.checked });
        }} /> Allow outside contributions</label>
      {team.shared && <input aria-label="Project link" readOnly value={window.location.href.split('?')[0]} onFocus={e => e.target.select()} />}
      <h3>Main branch protection</h3>
      <label><input type="checkbox" checked={team.protected} disabled={team.role !== 'owner'}
        onChange={e => act({ action:'protect', enabled:e.target.checked })} /> Require an independent approval before merging</label>
      <p>Protected projects accept changes to main only through pull requests. New commits on either side reset approvals.</p>
    </section>}
    {tab === 'history' && <section className="team-box">
      <h3>All project commits</h3>
      {team.history.map(r => <div key={r.id} className="team-item">
        <div className="team-row">
          <code>{r.id.slice(0,8)}</code>
          <strong>{r.message}</strong>
          <small>@{r.handle} · {new Date(r.created_at).toLocaleString()}</small>
          <button className="push" onClick={() => run(async api =>
            setPast(past?.id === r.id ? null : program(await api.teams.revision(id,r.id))))}>
            {past?.id === r.id ? 'Hide' : 'Inspect'}</button>
          {writable && branch.head_revision_id !== r.id &&
            <button onClick={() => {
              if (window.confirm('Create a new commit restoring this version on ' + branch.name + '?'))
                act({ action:'restore', branch:branch.id, expectedHead:branch.head_revision_id, revision:r.id });
            }}>Restore on {branch.name}</button>}
        </div>
        {past?.id === r.id && <CodeEditor project={{ ...past, title }} collaboration={{ canWrite:false }} />}
      </div>)}
      {team.more && <button onClick={() => run(async api => {
        const page = await api.teams.overview(id,team.more);
        setTeam({ ...team, history:[...team.history,...page.history], more:page.more });
      })}>Older commits</button>}
    </section>}
    {['discussion','pull','issue'].includes(tab) && (detail ?
      <Review title={title} key={detail.thread.id} detail={detail} team={team} busy={busy} act={act} back={() => go(tab)} dirty={dirty} onDirty={onDirty} /> :
      <section className="team-box team-stack">
        {team.role !== 'reader' && (team.role !== 'guest' || tab === 'pull') && (tab !== 'pull' || canPull ?
          <form className="team-stack" key={tab} onSubmit={e => {
            e.preventDefault();
            act({ action:tab, branch:branch.id, ...Object.fromEntries(new FormData(e.currentTarget)) });
          }}>
            <h3>{tab === 'pull' ? branch.name + ' → main' : 'New ' + tab}</h3>
            <input name="title" placeholder="Title" aria-label="Title" required maxLength={160} />
            <textarea name="body" placeholder="Describe it for your team" aria-label="Description" maxLength={8000} />
            <button className="button-primary">Open {tab === 'pull' ? 'pull request' : tab}</button>
          </form> : <p>To open a pull request, select one of your branches with new commits and no open request.</p>)}
        {!threads.length && <p>No {tabs[tab].toLowerCase()} yet.</p>}
        {threads.map(t => <div className="team-row team-item" key={t.id}>
          <button onClick={() => go(tab,branch.id,t.id)}>{t.title}</button>
          <small>@{t.handle}</small><span className="push">{t.status}</span>
        </div>)}
      </section>)}
  </fieldset>;
}
