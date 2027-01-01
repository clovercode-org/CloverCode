import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../lib/AuthContext';
import { supabase } from '../lib/supabase';
import { isStoredProject } from '../lib/project-storage';
import TeamProject from './TeamProject';
import './teams.css';

function ProjectList({ user }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('');
  useEffect(() => {
    let active = true;
    async function load() {
      const { data: memberships, error } = await supabase.from('project_contributors')
        .select('project_id').eq('user_id',user).eq('status','accepted');
      if (error) throw error;
      const owned = await supabase.from('projects').select('id,title,updated_at,author_id')
        .eq('author_id',user).order('updated_at',{ascending:false});
      if (owned.error) throw owned.error;
      const projects = new Map(owned.data.map(p => [p.id,p]));
      for (let i=0; i<memberships.length; i+=60) {
        const ids = memberships.slice(i,i+60).map(r => r.project_id);
        const joined = await supabase.from('projects').select('id,title,updated_at,author_id').in('id',ids);
        if (joined.error) throw joined.error;
        for (const p of joined.data) projects.set(p.id,p);
      }
      if (active) setItems([...projects.values()].sort((a,b) => Date.parse(b.updated_at)-Date.parse(a.updated_at)));
    }
    load().catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  },[user]);
  if (error) return <p role="alert">{error}</p>;
  if (!items) return <p>Loading your projects…</p>;
  const filtered = items.filter(p => p.title?.toLowerCase().includes(filter.trim().toLowerCase()));
  return <section className="team-box">
    <div className="team-row">
      <h2>Your projects</h2>
      <input type="search" aria-label="Filter projects" placeholder="Filter projects" value={filter}
        onChange={e => setFilter(e.target.value)} />
      <Link to="/notifications">Invitations</Link>
    </div>
    {!filtered.length && <p>{items.length ? 'No matching projects.' : 'Save a program or accept a contributor invitation to get started.'}</p>}
    {filtered.map(p => <div className="team-row team-item" key={p.id}>
      <Link to={'/collaboration/' + p.id}>{p.title}</Link>
      <span className="push">{p.author_id === user ? 'Owner' : 'Contributor'}</span>
      <Link to={'/project/' + p.id}>View program</Link>
    </div>)}
  </section>;
}

function ExistingProject({ id }) {
  const [project, setProject] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    async function load() {
      const { data, error } = await supabase.from('projects')
        .select('id,title,code,author_id,is_published').eq('id',id).maybeSingle();
      if (error || !data) throw Error('This project is unavailable.');
      if (active) setProject(data);
    }
    load().catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [id]);
  if (error) return <p role="alert">{error}</p>;
  if (!project) return <p>Opening project…</p>;
  if (!isStoredProject(project.code)) return <section className="team-box team-stack">
    <h2>{project.title}</h2>
    <p>The owner needs to save this program in the current editor before enabling collaboration.</p>
    <Link to={'/project/' + id}>View program</Link>
  </section>;
  return <TeamProject id={id} title={project.title} />;
}

export default function Teams() {
  const { id } = useParams();
  const { session, loading } = useAuth();
  const user = session?.user?.id;
  return <main className="teams">
    <header className="team-row">
      <h1><Link to="/collaboration">Collaboration</Link></h1>
      <span className="beta-tag">Beta</span>
      {id && <Link className="push" to={'/project/' + id}>View program</Link>}
    </header>
    {loading ? <p>Loading…</p> : !user ? <Link to="/login">Sign in to collaborate</Link> :
      id ? <ExistingProject id={id} key={user + id} /> : <ProjectList user={user} key={user} />}
  </main>;
}
