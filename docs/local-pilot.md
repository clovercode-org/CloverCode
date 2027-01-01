# Run CloverCode against the private pilot

The frontend runs on your computer and connects to the shared pilot services. Changes persist there and other testers may see them. Use your assigned test identity and create new test projects. Leave existing member accounts and projects alone.

## Before you start

Ask the operator for an individual private connection, the pilot **publishable browser key** and your own test email and password. The source archive gives you no server access. You can review the code and run the offline tests before receiving access.

Use Node.js 24 and npm. From the extracted folder containing `package.json`, run these commands in PowerShell.

```powershell
npm.cmd ci
Copy-Item .env.pilot.example .env.pilot.local
```

If the operator gave you a prepared `.env.pilot.local`, use that file instead of copying the template. Otherwise put the pilot browser key after `CLOVER_PILOT_PUBLISHABLE_KEY=` in the local file. This is the only setting you need. It is visible to the browser. Keep passwords, privileged keys and production configuration out of it.

Start your assigned connection, then run the following command.

```powershell
npm.cmd run dev:pilot
```

On macOS or Linux use `npm` and `cp` in place of `npm.cmd` and `Copy-Item`.

Open [the local app](http://127.0.0.1:19380/app/) in a separate browser profile. Confirm the **Pilot** badge beside CloverCode before signing in. Use the exact numeric address. The normal development command can reach live storage. GitHub, Google and outbound email are disabled for this exercise.

## Try a review with a teammate

Before inviting testers, the database operator should apply `20261231010000_fix_contributor_acceptance.sql` and then `20261231020000_project_invitations.sql` to the pilot database. The second migration keeps the invitation and membership together in Supabase. It requires the existing `profiles.standing`, `project_contributors.status` and `responded_at` fields. The browser only needs the pilot publishable key.

An earlier V2-only invitation stays with V2. If it fails, the owner can send a fresh invitation using this branch. The recipient should accept the new one. Do not manually add a membership based on a browser-supplied project ID.

1. As owner, create and save a new test program. Open Manage contributors, add the second test account and open Collaboration. Enable collaboration on this program.
2. As contributor, confirm the project is absent from your collaboration list. Accept the invitation in Notifications, reload Collaboration and open the project. Create a branch, change a line, save it and open a pull request. Check that main still has its original code.
3. As owner, inspect the diff, approve and merge. Reload the project in both sessions and check main and the history.
4. Stop Vite with Ctrl+C and close the private connection when finished.

Offline checks run with `node --test --test-concurrency=1 tests/*.test.mjs`. These checks do not require a browser key or pilot access.

## Connection map

| Local address | Purpose |
| --- | --- |
| 127.0.0.1:19380 | Vite serves the local checkout. This origin also matches the pilot login redirects, API and image links. |
| 127.0.0.1:19383 | Private site gateway for Auth, database API, Realtime, storage, functions, V2 collaboration, Arcade and scores. |
| 127.0.0.1:19382 | Private signed image uploads. |

If startup fails, confirm both private forwards are running, the browser key belongs to this pilot and port 19380 is free. The hosted pilot tunnel also uses 19380. Ask the operator to switch to the development connection if needed. Avoid changing ports, exposing Vite on the LAN, or falling back to ordinary development mode.

## Pilot-only code

| File | What changes in pilot mode |
| --- | --- |
| [package.json](../package.json) and [vite.config.js](../vite.config.js) | `dev:pilot` selects the development-only configuration. Pilot builds and previews are rejected. |
| [scripts/pilot.mjs](../scripts/pilot.mjs) | Pins the loopback addresses, replaces live storage proxies, checks the gateway and upload connection, and sets the browser request policy. |
| [.env.pilot.example](../.env.pilot.example) | Template for the ignored local browser key. |
| [App.jsx](../src/App.jsx) and [AuthPage.jsx](../src/pages/AuthPage.jsx) | Adds the badge and presents test-account login only. Login restrictions in the UI are for convenience. The backend remains responsible for access control. |
| [tests/local-pilot.test.mjs](../tests/local-pilot.test.mjs) | Covers isolation, startup checks, routing and browser settings. |

The standard Supabase, storage, collaboration and Arcade clients use the same interfaces in both modes. No schema installation, database login or separate collaboration backend is needed on a developer machine.
