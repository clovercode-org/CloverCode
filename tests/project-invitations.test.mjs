import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import {
  inviteContributor,
  answerInvitation,
} from '../src/lib/project-invitations.js';

const db = new PGlite();
const owner = randomUUID(),
  recipient = randomUUID(),
  outsider = randomUUID();
const project = randomUUID();
const read = (path) =>
  readFileSync(new URL('../' + path, import.meta.url), 'utf8');

before(async () => {
  // Exercise both migrations with the ordinary caller's restricted grants.
  await db.exec(`
    create role authenticated;
    create role anon;
    create role service_role;
    create schema auth;
    create function auth.uid() returns uuid language sql as
      $$ select current_setting('request.jwt.claim.sub', true)::uuid $$;
    create table profiles (id uuid primary key, standing text default 'outstanding');
    create table projects (id uuid primary key, author_id uuid references profiles);
    create table project_notifications (
      id uuid primary key default gen_random_uuid(), actor_id uuid references profiles,
      recipient_id uuid references profiles, project_id uuid references projects,
      notification_type text, created_at timestamptz default now(), read_at timestamptz
    );
    create table project_contributors (
      id uuid primary key default gen_random_uuid(), project_id uuid references projects,
      user_id uuid references profiles, status text default 'accepted', responded_at timestamptz
    );
    alter table projects enable row level security;
    alter table project_notifications enable row level security;
    alter table project_contributors enable row level security;
    grant select on projects, project_notifications, project_contributors to authenticated;
    grant insert on project_contributors to authenticated;
    create policy inbox on project_notifications for select to authenticated
      using (recipient_id = auth.uid());
    create policy accepted on project_contributors for select to authenticated
      using (status = 'accepted');
    create policy draft_access on projects for select to authenticated
      using (author_id = auth.uid() or exists (
        select from project_contributors c where c.project_id = projects.id and c.user_id = auth.uid()
          and c.status = 'accepted'));
    create policy recipient_insert on project_contributors for insert to authenticated
      with check (user_id = auth.uid() and exists (
        select from project_notifications n where n.recipient_id = auth.uid()
          and n.actor_id <> auth.uid() and n.project_id = project_contributors.project_id
          and n.notification_type = 'contributor_invite' and n.read_at is null));
    grant usage on schema auth to authenticated;
    insert into profiles(id) values ('${owner}'), ('${recipient}'), ('${outsider}');
    insert into projects values ('${project}', '${owner}');
  `);
  await db.exec(
    read('supabase/migrations/20261231010000_fix_contributor_acceptance.sql'),
  );
  await db.exec(
    read('supabase/migrations/20261231020000_project_invitations.sql'),
  );
});
after(async () => db.close());

async function login(user) {
  await db.exec(
    `reset role; set role authenticated; set request.jwt.claim.sub = '${user}'`,
  );
}

const client = {
  async rpc(name, args) {
    const sql =
      name === 'invite_project_contributor'
        ? 'select invite_project_contributor(p_project => $1, p_recipient => $2) as value'
        : 'select respond_project_invitation(p_invitation => $1, p_accept => $2) as value';
    assert.ok(
      ['invite_project_contributor', 'respond_project_invitation'].includes(
        name,
      ),
    );
    const values =
      name === 'invite_project_contributor'
        ? [args.p_project, args.p_recipient]
        : [args.p_invitation, args.p_accept];
    const { rows } = await db.query(sql, values);
    return { data: rows[0].value };
  },
};
const send = () => inviteContributor(client, project, recipient);
const answer = (id, accept) =>
  answerInvitation(client, assert.fail, { id, source: 'legacy' }, accept);
const members = async () =>
  (await db.query('select user_id from project_contributors')).rows;

test('no anonymous calls, forged invitations or direct joins without an invitation', async () => {
  await db.exec('set role anon');
  await assert.rejects(send, /permission denied/);
  await assert.rejects(answer(randomUUID(), true), /permission denied/);
  await login(outsider);
  await assert.rejects(send, /Only the project owner/);
  await assert.rejects(
    db.query(
      'insert into project_contributors(project_id,user_id) values ($1,$2)',
      [project, outsider],
    ),
    /row-level security/,
  );
  await login(owner);
  await assert.rejects(
    inviteContributor(client, project, owner),
    /Invalid invitation/,
  );
});

test('only the recipient can answer, declining confers no access and allows a later invite', async () => {
  await login(owner);
  const id = await send();
  assert.equal(await send(), id);
  assert.deepEqual(await members(), []);
  await login(outsider);
  await assert.rejects(answer(id, true), /unavailable/);
  await login(recipient);
  await answer(id, false);
  await assert.rejects(answer(id, true), /already answered/);
  assert.deepEqual(await members(), []);
});

test('a change in standing blocks acceptance without granting draft access', async () => {
  await login(owner);
  const id = await inviteContributor(client, project, outsider);
  await db.exec(
    `reset role; update profiles set standing = 'suspended' where id = '${outsider}'`,
  );
  await login(outsider);
  await assert.rejects(answer(id, true), /no longer valid/);
  assert.deepEqual((await db.query('select * from projects')).rows, []);
  await answer(id, false);
  await db.exec(
    `reset role; update profiles set standing = 'outstanding' where id = '${outsider}'`,
  );
});

test('ownership is rechecked and a failed membership insert leaves the invitation unread', async () => {
  await login(owner);
  const id = await send();
  await db.exec(`reset role; update projects set author_id = '${outsider}'`);
  await login(recipient);
  await assert.rejects(answer(id, true), /no longer valid/);
  await db.exec(`reset role; update projects set author_id = '${owner}';
    alter table project_contributors add constraint force_failure check(false)`);
  await login(recipient);
  await assert.rejects(answer(id, true), /force_failure/);
  assert.deepEqual(await members(), []);
  assert.equal(
    (
      await db.query('select read_at from project_notifications where id=$1', [
        id,
      ])
    ).rows[0].read_at,
    null,
  );
  await db.exec(
    'reset role; alter table project_contributors drop constraint force_failure',
  );
  await login(recipient);
  assert.deepEqual((await db.query('select * from projects')).rows, []);
  await answer(id, true);
  assert.deepEqual(await members(), [{ user_id: recipient }]);
  assert.deepEqual((await db.query('select id from projects')).rows, [
    { id: project },
  ]);
  await assert.rejects(answer(id, true), /already answered/);
  await login(owner);
  await assert.rejects(send, /Already a contributor/);
});

test('a V2-only notification never authorizes a Supabase write', async () => {
  const id = randomUUID();
  const invite = { source: 'v2', id, project_id: project };
  const reject = async () => {
    throw Error('Contributor acceptance unavailable');
  };
  await assert.rejects(
    answerInvitation(null, reject, invite, true),
    /send a new invitation/,
  );
  await answerInvitation(
    null,
    async (path, options) => {
      assert.equal(path, '/api/v2/me/invitations/' + id + '/respond');
      assert.deepEqual(options.body, { accept: false });
      return { notificationId: id, accepted: false };
    },
    invite,
    false,
  );
});

test('Manage contributors and first save both use the database invitation flow', () => {
  for (const path of ['Buttons/Collab.jsx', 'save-program.jsx']) {
    const source = read('src/components/CodeEditor/' + path);
    assert.match(source, /await inviteContributor\(supabase,/);
    assert.doesNotMatch(source, /\/invitations/);
  }
});
