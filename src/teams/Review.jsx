import { useMemo, useState } from 'react';
import { diffLines } from 'diff';
import CodeEditor from '../components/CodeEditor/main';

import { program } from './program';

function files(revision) {
  const { code } = program(revision);
  return new Map(code.format === 'multifile'
    ? code.files.map(f => [f.name, f.content])
    : [[code.format === 'pjs' ? 'program.js' : 'program', code.source]]);
}

function metadata(revision) {
  const data = { ...program(revision).code, title: revision.title };
  delete data.source;
  delete data.files;
  return JSON.stringify(data,null,2);
}

function Patch({ name, before, after, annotate }) {
  const parts = diffLines(before ?? '', after ?? '', { maxEditLength: 1500, timeout: 150 });
  let number = 0;
  return <details className="team-patch" open>
    <summary>{name} {before == null ? '· added' : after == null ? '· removed' : ''}</summary>
    {!parts ? <p>Large change. Open the preview to inspect the complete file.</p> :
      parts.map((part, index) => {
        const first = number + 1;
        if (!part.removed) number += part.count;
        const lines = part.value.replace(/\n$/, '').split('\n');
        return <div key={index} className={part.added ? 'added' : part.removed ? 'removed' : ''}>
          {lines.length > 500 ? <pre>{part.value}</pre> : lines.map((line,i) => (
            <div className="team-line" key={i}>
              <button disabled={!annotate || part.removed} title="Comment on this line"
                onClick={() => annotate({ filename:name, line:first+i })}>
                {part.removed ? '−' : (part.added ? '+' : '') + (first+i)}
              </button>
              <code>{line}</code>
            </div>
          ))}
        </div>;
      })}
  </details>;
}

function Diff({ before, after, annotate }) {
  const left = files(before);
  const right = files(after);
  const names = [...new Set([...left.keys(), ...right.keys()])].filter(k => left.get(k) !== right.get(k));
  return <>
    {metadata(before) !== metadata(after) && <Patch name="Project settings" before={metadata(before)} after={metadata(after)} />}
    {names.map(name => <Patch key={name} name={name} before={left.get(name)} after={right.get(name)} annotate={annotate} />)}
    {!names.length && metadata(before) === metadata(after) && <p>No differences.</p>}
  </>;
}

export default function Review({ title, detail, team, act, back, busy, dirty, onDirty }) {
  const { thread:t, replies, comparison:c } = detail;
  const [anchor, setAnchor] = useState(null);
  const [mode, setMode] = useState('diff');
  const admin = ['owner','maintainer'].includes(team.role);
  const author = team.member === t.author;
  const canComment = (team.role !== 'guest' || author) && team.role !== 'reader' && t.status === 'open';
  const refs = { thread:t.id, ...(c && { source:c.source.id, target:c.main.id }) };
  const conflict = c && c.code === null;
  const resolving = mode === 'resolve' && conflict && author;
  const preview = useMemo(() => c && program(mode === 'merged' && !conflict ?
    { ...c.source, code:c.code } : c.source), [mode, conflict, c]);
  const [note, setNote] = useState('');
  async function send(action) {
    if (await act({ action, ...refs, ...anchor, body:note })) {
      setAnchor(null);
      setNote('');
    }
  }
  return <section className="team-stack">
    <div className="team-box team-stack">
      <div className="team-row">
        <button onClick={back}>← All</button>
        <h2>{t.title}</h2>
        <span className="push">{t.status} · @{t.handle}</span>
        {canComment && (admin || author) && <button onClick={() => act({ action:'close', ...refs })}>Close</button>}
      </div>
      {t.body && <p className="team-comment">{t.body}</p>}
      {c && <>
        <div className="team-row">
          <code>{team.branches.find(b => b.id === t.branch_id)?.name} → main</code>
          <strong>{conflict ? 'Conflicts' : c.blocked ? 'Changes requested' :
            c.approved ? 'Approved' : team.protected ? 'Review required' : 'Ready for review'}</strong>
          {admin && <button className="button-primary push"
            disabled={busy || conflict || c.blocked || (team.protected && !c.approved)}
            onClick={() => act({ action:'merge', ...refs })}>Merge into main</button>}
        </div>
        <div className="team-row">
          {Object.entries({ diff:'Proposed changes', main:'Changes on main', preview:'Preview branch',
            ...(!conflict ? { merged:'Preview merge' } : author ? { resolve:'Resolve conflicts' } : {}) })
            .map(([key,label]) => <button key={key} aria-pressed={key === mode} onClick={() => {
              if (!dirty.current || window.confirm('Discard unsaved conflict edits?')) setMode(key);
            }}>{label}</button>)}
        </div>
        {mode === 'diff' || mode === 'main' ?
          <Diff before={c.base} after={mode === 'main' ? c.main : c.source}
            annotate={mode === 'diff' && canComment ? point => {
              setAnchor(point);
              document.getElementById('review-note')?.focus();
            } : null} /> :
          <>
            {resolving && <>
              <p>Start with your branch. Incorporate the changes from main shown below before saving. This creates a new version for review.</p>
              <Diff before={c.base} after={c.main} />
            </>}
            <CodeEditor key={mode} project={{ ...preview, title }} collaboration={{
              canWrite: !!resolving, resolving, busy, onDirty: resolving ? onDirty : null,
              save: async code => {
                const ok = await act({ action:'resolve', ...refs, code });
                if (ok) setMode('diff');
                return ok;
              },
            }} />
          </>}
      </>}
    </div>
    <div className="team-box team-stack">
      <h3>Conversation</h3>
      {replies.map(r => <div key={r.id} className="team-item">
        <strong>@{r.handle} {r.decision === 'approve' ? 'approved' : r.decision === 'changes' ? 'requested changes' : ''}</strong>
        <small>{new Date(r.created_at).toLocaleString()} {r.filename && r.filename + ' line ' + r.line}
          {r.source && ' · ' + r.source.slice(0,8)}
          {c && (r.source !== c.source.id || r.target !== c.main.id) && ' · outdated'}</small>
        <p className="team-comment">{r.body}</p>
      </div>)}
      {canComment && !resolving && <>
        {anchor && <button onClick={() => setAnchor(null)}>{anchor.filename} · line {anchor.line} ×</button>}
        <textarea id="review-note" placeholder="Add a comment" aria-label="Comment" maxLength={8000}
          value={note} onChange={e => setNote(e.target.value)} />
        <div className="team-row">
          <button disabled={!note.trim()} onClick={() => send('comment')}>Comment</button>
          {c && !author && <>
            <button disabled={!note.trim()} onClick={() => send('changes')}>Request changes</button>
            <button className="button-primary" onClick={() => send('approve')}>Approve</button>
          </>}
        </div>
      </>}
    </div>
  </section>;
}
