/**
 * IL REGISTRO DI CHI SCAVALCA LA RLS.
 *
 * `service_role` ha `bypassrls`: un client costruito con quella chiave legge e scrive ogni org di
 * ogni cliente. La RLS è la difesa, e questo file elenca i punti in cui è spenta — uno per riga,
 * con il motivo accanto, perché un'eccezione dichiarata in cinque posti diversi diverge alla prima
 * modifica e diverge in silenzio.
 *
 * Una voce nuova è una riga qui. Un percorso che non è qui non ottiene il client: `createServiceRoleDb`
 * esige la voce, quindi il default è la chiave anon e la RLS accesa.
 *
 * ⚠️ Nessuna voce vale per una richiesta che porta un `org_id` scelto da chi chiama. Il criterio
 * è uno: la service role serve quando NON c'è un utente a cui chiedere i permessi — un cron, un
 * webhook, la ricerca di una chiave API prima di sapere chi è. Se un utente c'è, il suo JWT basta.
 */
export type ServiceRoleUse = {
  /** Dove vive il codice che lo usa. */
  path: string;
  /** Perché non può esistere un JWT utente su quel percorso. */
  why: string;
  /** Le tabelle che tocca: il perimetro da riguardare quando il registro cresce. */
  tables: readonly string[];
};

export const SERVICE_ROLE_USES: readonly ServiceRoleUse[] = [
  {
    path: 'src/lib/server/page-shares/public-db.ts — pageShareDb (route /v/[token])',
    why: "A shared page is opened by anyone who holds the link, with no account and no session, so no user JWT exists and RLS would hide the row from everyone. The route accepts only a token from the URL, hashes it with sha256 and reads the one page_shares row whose token_hash matches and whose revoked_at is null, selecting only title and html. It writes nothing, lists nothing and never reads a row by id or org. The token is 32 random bytes and only its hash is stored, so a row cannot be found without the link. Creating and revoking links runs with the owner's own JWT under RLS, never with this client.",
    tables: ['page_shares']
  },
  {
    path: 'src/lib/server/cloud/visitor-db.ts — visitorDb (page /s/[id], its verdict action, /s/[id]/snapshot/[...path], the links list of the /app dashboard and the session comments API)',
    why: "A share link is opened by a signed-in visitor who is usually outside the host's org, so RLS (auth_org_ids) hides the session row from them and every visit would be a 404. The routes require a signed-in user, then read the one share_sessions row of the id in the URL, resolve the visitor's role (a removed member gets none and is refused), and, when the host chose collaborators-only, check the visitor belongs to the host org (orgs_members) and turn anyone else away; it writes only that user's share_members row and verdict for that session. The /app dashboard lists links with the same client because the sessions a user opened belong to other orgs: it reads only share_sessions rows the user hosts or has a share_members row for, orgs_members rows of that user, and host names, and writes nothing. org_id is copied from the session row, never from the request. The comments API lists and adds comments of the one session in the URL for a signed-in caller whose role in it resolves (host or non-removed visitor, any org); only the host may name another author, who must hold a role in that session.",
    tables: ['share_sessions', 'share_members', 'orgs_members', 'share_revisions', 'share_verdicts', 'share_comments', 'profiles', 'storage.objects']
  },
  {
    path: 'src/lib/server/cloud-vm/preview-bucket.ts — previewBucket (routes /api/cloud/previews and /p/[id])',
    why: "Feega Cloud client previews live in the private bucket `cloud-previews`, which grants nothing to anon/authenticated. Writes and deletes run only after the route checked the caller is signed in and has GitHub read access to the repo; reads serve a client who has no account, only a signed preview token checked before any call. Paths are <random id>/meta.json and <random id>/site/<normalized path>, never outside the id folder. It touches no table.",
    tables: ['storage.objects']
  },
  {
    path: 'src/lib/server/cloud-vm/room-gate.ts — roomGate (route /api/cloud/room)',
    why: "A Feega Cloud room is a private Realtime channel whose RLS admits only rows of cloud_room_members, and that table grants no write to anon/authenticated: a user must never seat themselves. The route upserts one (room, user_id, expires_at) row only after it checked the caller is signed in and has GitHub read access to the repo, or a connect code signed by the server; room is the server-derived channel name, user_id the session user or a fresh seat id, never a request value. It reads nothing.",
    tables: ['cloud_room_members']
  },
  {
    path: 'src/lib/server/updates/subscribers-db.ts — dbSubscribe (rotta POST /api/v1/updates/subscribe)',
    why: "The editor asks for an email after the first edit with no sign-in, so there is no user and no JWT, and update_subscribers grants nothing to anon/authenticated. It upserts one zod-validated, lowercased email and reads nothing.",
    tables: ['update_subscribers']
  },
  {
    path: 'src/lib/server/cli-device-db.ts — dbDeviceStore (routes /api/v1/cli/device, /api/v1/cli/device/token and page /cli/device)',
    why: "A terminal that cannot open a browser asks for a device code before any sign-in, and later polls for the session with only that code: no user and no JWT exist on those calls, and cli_device_codes grants nothing to anon/authenticated. The approval page runs after the user signed in, but the row it updates is found by the user code alone. Rows hold a hash of the device code, the user code, an expiry and the session sealed with the server secret; they are deleted when claimed.",
    tables: ['cli_device_codes']
  },
  {
    path: 'src/lib/server/telemetry/usage-db.ts — dbSink (rotta POST /api/v1/telemetry e initialize di /mcp)',
    why: "L'estensione e `npx feega` mandano l'uso prima e senza alcun login: non esiste un utente né un JWT, e la tabella non concede nulla ad anon/authenticated. Solo insert di righe validate da zod (evento, id anonimi dell'installazione e della sessione, versione, editor, OS, dispositivo, contatori, paese/regione/città dagli header Vercel, metadati del progetto come framework, gestore pacchetti, fasce di dimensione, host e visibilità del repo, hash salato dell'URL di un repo privato, id dispositivo hashato, browser e form factor ricavati dallo user agent senza salvarlo), mai IP, utente, percorsi, nomi di file o contenuto; l'initialize di /mcp, dopo il token, inserisce una sola riga mcp_session con il nome normalizzato del client, id casuali e nessun dato dell'utente; non legge nulla.",
    tables: ['usage_events']
  },
  {
    path: 'src/lib/server/admin/stats-db.ts — statsDb (page /app/admin/stats)',
    why: "usage_events grants nothing to anon/authenticated, and the rows are anonymous installs, not the viewer's org. The page load checks the signed-in email against the ADMIN_EMAILS allowlist before any call. Read-only: SQL functions that return aggregate counts, plus the admin_active_now, admin_countries, admin_countries_v2, admin_retention, admin_retention_v2, admin_retention_v3, admin_stickiness functions, which return counts per country, minute, day, week and week; admin_retention_v2 and v3 take fixed-whitelist filter arguments (unit, population, cohort entry, return event, CI, internal devices, day or week) and return the same counts; the v3 and countries_v2 functions leave out the installs seen on a device of the admin_internal_devices list. Until those functions exist it falls back to selecting install_id, created_at and country from usage_events (anonymous install ids, no emails) and aggregating in memory; the page never sends ids or rows to the browser.",
    tables: ['usage_events']
  },
  {
    path: 'src/lib/server/crm/supabase-repo.ts — crmRepo (page /app/admin/crm)',
    why: "crm_contacts and crm_events are the founder's outreach list: they grant nothing to anon/authenticated, and no org policy can express an ADMIN_EMAILS allowlist. The layout load and every form action check the signed-in email against that allowlist before any call. The org_id of every row is the admin's own first org (orgs_members of the signed-in user), never a request value. It lists, inserts and updates contacts and lists and inserts timeline events of that org, and reads only the admin's own orgs_members row. crm_influencers and crm_influencer_events are the paid-promotion shortlist, with the same grants and the same checks: it lists, inserts and updates influencers and lists and inserts their events, always filtered by that org. crm_email_templates holds the founder's outreach email templates: it lists, inserts, updates and deletes them, always filtered by that org.",
    tables: ['crm_contacts', 'crm_events', 'crm_influencers', 'crm_influencer_events', 'crm_email_templates', 'orgs_members']
  },
  {
    path: 'src/lib/server/admin/internal-devices-db.ts — internalDevicesDb (page /app/admin/stats/devices)',
    why: "admin_internal_devices keeps the hashed ids of the team's own machines so the admin numbers leave them out; it grants nothing to anon/authenticated and its rows are not the viewer's org. The page load and both form actions check the signed-in email against the ADMIN_EMAILS allowlist before any call. It lists the rows with their event counts through admin_internal_devices_overview, upserts one row (a 32 hex device id and a label of at most 60 characters, both validated before the call) and deletes one row by id. It never returns events, install ids or any other user's data.",
    tables: ['admin_internal_devices', 'usage_events']
  },
  {
    path: 'src/lib/server/admin/projects-db.ts — projectsDb (page /app/admin/stats/projects)',
    why: "Project and device stats cover every anonymous install, so no org-scoped JWT can read them, and usage_events grants nothing to anon/authenticated. The page layout checks the signed-in email against the ADMIN_EMAILS allowlist before any call. Read-only: the admin_projects_summary function returns counts per stack and device bucket plus public repo names; until it exists it falls back to selecting project_detected and opened rows (stack, buckets, hashed device id, public repo names) from usage_events and aggregating them in memory; the page only receives counts and the names of public repos, never install ids, hashes or private repo names.",
    tables: ['usage_events']
  },
  {
    path: 'src/lib/server/admin/growth-db.ts — growthDb (pages /app/admin/stats/growth and /adoption)',
    why: 'Growth counts cover every org and every install, so no org-scoped JWT can read them, and usage_events grants nothing to anon/authenticated. The page layout checks the signed-in email against the ADMIN_EMAILS allowlist before any call. Read-only: the admin_growth_first_days and admin_growth_first_days_v2 functions return first-day counts per metric (v2 leaves out the installs seen on an internal device) over usage_events, profiles, orgs, share_sessions, share_members, cloud_projects and github_connections; until it exists it falls back to selecting one id and one timestamp per row from the same tables. The page only receives per-day counts, never ids, emails or names.',
    tables: ['usage_events', 'profiles', 'orgs', 'share_sessions', 'share_members', 'cloud_projects', 'github_connections']
  },
  {
    path: 'src/lib/server/admin/usage-rows-db.ts — usageRowsDb (pages /app/admin/stats/funnel, /errors and /sources)',
    why: 'The funnel and the error log read the events of every anonymous install, so no org-scoped JWT can read them, and usage_events grants nothing to anon/authenticated. The page layout and the timeline route check the signed-in email against ADMIN_EMAILS before any call. Read-only: it selects a fixed list of non-identifying columns (event, error class, install and session ids, editor, os, framework, country, version, timestamps) with a date lower bound, an optional error-event filter and a lookup of one row by id with its neighbours on the same install. The page only receives counts, a short install prefix and event names, never a full install id.',
    tables: ['usage_events']
  },
  {
    path: 'src/lib/server/cloud-emails/send-once.ts — dbStore (sendOnce)',
    why: "An email goes out from a webhook, a cron or another user's action (an invite, a share, a failed payment), so the recipient has no session, and user_emails grants nothing to anon/authenticated: only the server writes it. user_id is the recipient the caller resolved, never a value chosen by a request. It inserts one (user_id, kind, ref_id) row to claim the send, deletes that same row if the send fails, and reads nothing.",
    tables: ['user_emails']
  },
  {
    path: 'src/lib/server/product-events/track.ts — track',
    why: "Il funnel nasce prima del login (un visitatore anonimo che arriva dalla landing) e la tabella non concede nulla ad anon/authenticated: solo il server scrive. Inserisce una riga con evento, id e props senza testo dei prompt; non legge nulla.",
    tables: ['product_events']
  },
  {
    path: 'src/lib/server/core-usage.ts — profileIsInternal',
    why: "Un evento di prodotto nasce anche fuori da una richiesta con sessione (un render che finisce, una chiave API): per escludere il team come fa il browser serve l'email dell'utente che ha agito. Legge solo profiles.email per quell'id, e fuori esce solo il booleano interno/no, mai l'email.",
    tables: ['profiles']
  },
  {
    path: 'src/lib/server/library/storage-store.ts — storageStore (routes /api/v1/library/pro/[id] and /api/v1/library/pro/[id]/preview)',
    why: "The Pro template source lives in the private bucket `library-pro`, which grants nothing to anon/authenticated: only the server reads it, and only after the route resolved the caller's org and the org's Cloud subscription was confirmed. The path read is <id>/latest.json or <id>/<version>/<framework>/<file>, where id is validated against a slug pattern and framework against a fixed list, never a free path from the caller. The preview route reads, for anyone, only the html variant (index.html and style.css) of an id listed in the public pro manifests: the rendered item that the live preview shows, never a framework source. Read-only; it writes nothing and touches no table.",
    tables: ['storage.objects']
  },
  {
    path: 'src/lib/server/cli-auth.ts — authenticateApiKey',
    why: "La chiave API va risolta in un utente PRIMA di sapere chi è: non esiste ancora un JWT su cui far girare la RLS. La lettura è su key_hash e non accetta nulla da chi chiama oltre la chiave stessa; dopo la risoluzione il lavoro continua con il client dell'utente.",
    tables: ['api_keys']
  },
  {
    path: 'src/lib/server/tenancy/bootstrap.ts — createFirstOrg (also every org made with "New organisation", team/orgs.ts createOrg)',
    why: "Alla creazione non esiste ancora una riga in orgs_members, quindi auth_org_ids() è vuoto e la policy rifiuterebbe l'insert della org e del suo primo membro. È l'unico punto in cui la RLS non può funzionare per costruzione: l'appartenenza sta nascendo. Non accetta un org_id da chi chiama — lo crea, e il membro è sempre l'utente della sessione. Legge/scrive anche credit_ledger (assertFreeOrgLimit): il limite di org gratuite è deciso qui, non altrove.",
    tables: ['orgs', 'orgs_members', 'credit_ledger']
  },
  {
    path: 'src/lib/server/tenancy/rename-org.ts — renameOrg',
    why: "The database refuses UPDATE on orgs to authenticated (20261114_orgs_read_only.sql), so a session cannot rename its own org. The onboarding action calls it only after listMemberships, with the user's own client (RLS), confirmed the caller is an owner of that org and its name is still the auto-created one; the org_id comes from that membership, never from the form. Writes only orgs.name and updated_at.",
    tables: ['orgs']
  },
  {
    path: 'src/lib/server/referrals/referrals.ts — referralsDb (qualifyOnOpen, called by the editor projects/seen route)',
    why: "A referral row belongs to the inviter's org and names the invitee, who has no right to write it: the database refuses writes on referrals to authenticated. When the invitee opens the editor the route has a signed-in user, but the row to qualify was created by someone else. The update is keyed by invitee_id = the session user, only touches rows already accepted and not yet qualified, and sets qualified_at once; it never takes an id from the request.",
    tables: ['referrals']
  },
  {
    path: 'src/lib/server/team/writer.ts — TeamCtx.writer (setRole, invite, resend, invite link, rename)',
    why: "A role change or an editor invite can add a paid seat, so no session may write orgs_members.role or orgs_invites: the database refuses both to authenticated (20261114_tenancy_writes_server_only.sql). The org_id comes from the URL or the caller's chosen membership, but runTeamOp reaches a write only after memberRole read the caller's role in that org with the caller's own client (RLS) and can() allowed the op, and after the seat check: the service role writes the one row that check approved, never a row chosen without it. Renaming writes only orgs.name and updated_at, after can() allowed Rename to an owner of that org (the database refuses UPDATE on orgs to authenticated). Removing a member, leaving and revoking an invite stay on the caller's session.",
    tables: ['orgs_members', 'orgs_invites', 'orgs', 'referrals']
  },
  {
    path: 'src/lib/server/tenancy/bootstrap.ts — acceptInvite',
    why: "Chi accetta non è ancora membro di quell'org: auth_org_ids() non la contiene, e la policy org_isolation su orgs_invites nasconderebbe l'invito proprio a chi lo sta usando. L'org_id non arriva da fuori, si LEGGE dalla riga trovata per impronta del token; il token in chiaro non è mai salvato e scaduto, inesistente o già speso rispondono tutti allo stesso modo. Legge anche credit_ledger (assertFreeOrgLimit): lo stesso limite di org gratuite di createFirstOrg si applica anche a un invito accettato. Accepting an editor reads orgs (the seat state) and, when a seat is charged, the owner's email in profiles to tell them.",
    tables: ['orgs_invites', 'orgs_members', 'credit_ledger', 'orgs', 'profiles', 'referrals']
  },
  {
    path: 'src/routes/api/v1/billing/seats/reconcile — the hourly seat reconcile and billing signals cron',
    why: "A cron has no user. It lists the orgs that have a synced subscription (billing_subscriptions, read from the Stripe Sync Engine tables), oldest checked first, and sets each Stripe item quantity to that org's count of editors. It reads orgs_members.role, writes orgs.seats_checked_at (its cursor) and, through recordPaidSeats, orgs.seats_paid/seats_paid_until. It then reads billing_signals (a failed payment, a trial ending, a paid invoice), records each signal once in billing_signals_sent so a retry does nothing twice, reads the owner's email in orgs_members and profiles to tell them, and captures the revenue event. Neither billing view nor billing_signals_sent grants anything to anon/authenticated for these rows. The credits subscriptions are not Pro: billing_subscriptions leaves them out, so the seat sync never touches them, and the same cron reads them from billing_addon_subscriptions only to ask Stripe for each one's latest paid invoices and grant the month's credits (see ai-credits/ledger-db.ts).",
    tables: ['orgs', 'orgs_members', 'profiles', 'billing_subscriptions', 'billing_addon_subscriptions', 'billing_signals', 'billing_signals_sent']
  },
  {
    path: 'src/lib/server/team/seat-billing.ts — recordPaidSeats',
    why: "orgs.seats_paid decides whether re-adding an editor this period is free, and orgs.seats_sync_until serialises seat changes per team, so no session may write either: a member who could set them would get free seats or block billing. syncSeats calls only the service-role RPCs claim_seat_sync, record_paid_seats (raises seats_paid within a period, in SQL) and release_seat_sync.",
    tables: ['orgs']
  },
  {
    path: 'src/lib/server/account/account-server.ts — deleteAccount',
    why: "Cancellare il proprio account (GDPR art. 17) tocca righe che la RLS non lascia toccare a nessun JWT: auth.users, i riferimenti actor_id in org condivise, lo storage `${userId}/` e quello delle org di cui l'utente era l'unico membro. Lo user_id è sempre quello della sessione, verificata di recente e confermata a mano; nessun org_id arriva da chi chiama. La funzione SQL delete_account rifiuta se un'org resterebbe senza proprietario, cancella solo le org senza altri membri, e scrive in account_deletions un conteggio senza dati personali.",
    tables: ['orgs_members', 'orgs', 'account_deletions', 'profiles', 'chat_threads', 'nodes', 'chat_messages', 'billing_subscriptions']
  },
  {
    path: 'src/lib/server/cloud/notify-db.ts — dbNotifyStore (session-shared push, the 15-minute comments digest cron)',
    why: "A push or a digest goes to other people: members who have no request in flight, and the digest runs from a cron with no user. RLS lets a user read only their own push_subscriptions, so reaching a teammate's device needs the service role. org_id and the recipient are read from the session row or the org being notified, never from a request body. Reads orgs_members (user ids of one org), push_subscriptions (endpoint and keys of those users), unresolved share_comments of one 15-minute window with their session, and profiles.email of the host; deletes only push_subscriptions rows the push service reported gone.",
    tables: ['orgs_members', 'push_subscriptions', 'share_comments', 'share_sessions', 'profiles']
  },
  {
    path: 'src/lib/server/mcp/oauth-db.ts — dbOAuthStore (routes /oauth/register, /oauth/authorize, /oauth/token, /oauth/revoke and /mcp)',
    why: "The remote MCP is called by Claude with an opaque Feega token, not a Supabase JWT, so no user JWT exists on these paths and mcp_oauth_* grant nothing to anon/authenticated. A grant row is created only after /oauth/authorize saw the signed-in user and the user pressed allow; its user_id is that session user, never a request value. Tokens and codes are stored as SHA-256 hashes. The profile settings page lists and revokes the grants of the signed-in user only: both queries filter on user_id from the session, and a revoke deletes the rows of that user and the client id in the form. Reads and writes touch only rows of the client, code or token hash presented.",
    tables: ['mcp_oauth_clients', 'mcp_oauth_codes', 'mcp_oauth_grants']
  },
  {
    path: 'src/lib/server/mcp/audit-db.ts — dbAudit (route /mcp)',
    why: "A /mcp tool call carries an MCP token that maps to a user_id, not a Supabase session, so there is no user JWT to insert with, and agent_actions grants insert to nobody but the server. A row is written only after the tool resolved the project from the caller's own teams and checked the edit role; org_id and project_id are copied from that resolved project and user_id from the verified token, never from the request. Arguments are redacted before they get here: file contents and snippets are stored as their length. The same writer deletes rows older than 30 days, at most once an hour. It reads nothing.",
    tables: ['agent_actions']
  },
  {
    path: 'src/lib/server/mcp/ports-db.ts — dbOrgIds, dbProjects, dbLive, dbCloudFacts, dbAccountOf, dbAllowanceOf, dbProjectName (route /mcp)',
    why: "A /mcp request carries an MCP token that maps to a user_id, not a Supabase session, so RLS has no JWT to evaluate. The org ids are read from orgs_members for that verified user_id only, and every project, presence and share_sessions query is filtered with .in('org_id', those ids): the tools never take an org_id from the request. open_project reads the caller's own orgs_members row for the project's org (role) and the plan of that org (orgs billing columns, editor count). Read-only.",
    tables: ['orgs_members', 'orgs', 'projects', 'project_presence', 'profiles', 'cloud_projects', 'share_sessions', 'team_projects', 'auth.users']
  },
  {
    path: 'src/lib/server/repos/github-connections.ts — githubVault (routes /api/cloud/*, /api/v1/me/settings/github and /mcp)',
    why: "The user-to-server GitHub token is sealed with the server secret and github_connections grants the authenticated role only the non-secret columns, so the sealed grant and the installation ids that authorise edits are readable and writable by the server alone. The remote MCP carries an MCP token that maps to a user_id, not a Supabase session, so it has no JWT either. Every call takes the user_id of the verified session or MCP token, never a request value, and touches only that user's row. The status shown to the user is read with the user's own JWT (RLS own row).",
    tables: ['github_connections']
  },
  {
    path: 'src/lib/server/repos/github-connections.ts — orgGithubVault (routes /api/cloud/github, /api/v1/site-edit/*)',
    why: "The team's GitHub grant is sealed with the server secret and org_github_connections grants the authenticated role only the non-secret columns, so the sealed grant is readable and writable by the server alone. Every call takes the org id of a verified membership: connecting needs owner or admin (ManageSites), and the Studio and extension routes use the grant only after the caller is a member allowed to use Studio and the site belongs to that org. The sealed grant never reaches the browser.",
    tables: ['org_github_connections']
  },
  {
    path: 'src/lib/server/github-account/team-live.ts — membersOf (routes /api/cloud/*, /api/v1/site-edit/*, /api/v1/sessions and /mcp)',
    why: "The team's GitHub grant lives on the org, and a legacy grant sealed to one member is re-sealed to the org the first time the org is read. Finding the members who hold a legacy grant needs the whole member list, which a content editor's JWT cannot read (RLS hides it) and a /mcp token has no JWT for. The org id is that of a verified membership or of a project the caller was already allowed to open, never a request value, and only user_id and role are selected: only the grants of roles allowed ManageGithub are adopted.",
    tables: ['orgs_members']
  },
  {
    path: 'src/lib/server/cloud-env/service-db.ts — envDb (routes /api/v1/projects/[id]/env and /api/v1/site-edit/keys, /invite-keys and /views)',
    why: "cloud_project_env lists names to org members through RLS and holds no value: each value is a Supabase Vault secret, written and read only by the SECURITY DEFINER functions cloud_env_set, cloud_env_delete and cloud_env_values, whose EXECUTE is granted to service_role alone. The route authenticates a signed-in user (never an API key), reads the project's org from the team_projects row under that user's own RLS, resolves the user's role in that org, and only then takes this client: names are listed for owner, admin and member, and writes and deletes need owner or admin (ManageSecrets). The functions take the org from the project row, never from the request, and updated_by is the signed-in user. Values are never read back to the caller. The site-edit routes use the same client for the project of a registered site (team_projects row of the site's org and repo): keys lists names to owner, admin and developer (UploadViewKeys), keys PUT stores only names that a view of the repo uses, invite-keys PUT stores environment variable names the editor read from the developer's own .env for a registered site (owner, admin and developer only, never read back), and views resolves the team_projects row of the site's org and repo through this client, since RLS hides it from content editors, then reads the values into server memory to run one view and returns rows only, never a name or a value.",
    tables: ['cloud_project_env']
  },
  {
    path: 'src/lib/server/cloud-sandbox/service-db.ts — sandboxDb (routes /api/cloud/sandbox/open, status, activity, stay and stop, /api/cloud/boards and /api/cloud/boards/[board], the crons /api/v1/cloud/sandbox/reap and stop-all, the cost line of the admin Billing page, and the project page /app/p/[project])',
    why: "The project page reads which share ids belong to the personal machine of a member, only to leave them out. The admin Billing page reads the sandbox sessions of every org, after the layout checked the signed-in email against ADMIN_EMAILS; it shows sums, never a row. cloud_sandboxes, cloud_sandbox_sessions and cloud_machine_projects grant the authenticated role select only: a sandbox row is written by the server after the route checked the user is signed in, belongs to the project's org and may edit, and the org is read from the team_projects row, never from the request. The reaper and stop-all are crons with no user. It also writes share_sessions.last_seen_at for the session of a sandbox the server runs, since nothing in the sandbox has a JWT to heartbeat with, and inserts the share_sessions row (and its cloud_projects row) for the member who opened the sandbox, host and org taken from that user and the project row. The abuse rules live here too: before an open the server reads the live sandboxes and the last day's sessions of the signed-in user and whether a pause flag covers that user or org; the reap cron writes a cloud_sandbox_flags row for a user or org past the daily thresholds, and one cloud_sandbox_reconciles row for every sandbox it closes, stops or removes (a sandbox no row knows is only stopped, and deleted after a day only when the ids in team_projects of its org, the only read of that table here, give no project that carries its name), which the admin Sandboxes page lists with the hours and cost of the week; the admin Sandboxes page, after the layout checked ADMIN_EMAILS, lists the flags and the last 50 sandboxes with shortened ids, resolves one flag per Unpause click, and reads one profile email only when the admin opens that row. When the server boots or wakes a sandbox it reads the cloud_project_env rows of that one project, taken from the team_projects row the route already checked the user may edit, and reads their values through cloud_env_values into the host process environment only; the status poll reads them again, for the same project, only to hide their values inside a failure or app reason before it reaches the page. It never writes the table. The tarball route (/api/v1/cloud/sandbox/tarball) is called by the sandbox itself with a one-use ticket and no user JWT: it spends the one cloud_tarball_tickets row whose sha-256 hash matches the Bearer ticket, ten minutes at most, bound to one repo and one sha, and takes the org from that row, never from the request; opening a sandbox on Agent37 inserts that row, storing the hash only. The keys-send code (/api/v1/keys-send and /api/v1/projects/[id]/env/send-code) uses the same table the same way, bound to the repo 'keys-send' and the project, so a code writes keys once. The save-out (saved-db.ts) records, for the project of a sandbox the server runs, the hidden autosave ref, the last saved commit, what was held back and the last error in cloud_saved_work, and reads it back to reopen from the last save; the project and org come from the sandbox row the route already checked, never from the request, and the reaper and the autosave cron run with no user. The table is read by org members through RLS and written only here. The boards routes read that same row to show the saved boards and write it when a member who may edit saves a board: project and org come from the team_projects row openProject read under the caller's own RLS, and nothing is written while the project is open in Cloud. The private copy of the files goes to the private bucket cloud-work-archives, written and signed only by the server. A machine calling the credits and model routes carries a signed credential (sandbox id, team and opener, 20 minutes) instead of a user session: the routes verify the signature and that the sandbox row is still live, take the team from the credential, never from the request, and read that team's credit buckets, credit use and plan with this client. When an editor opens a Cloud project of a Pro team, its one-off free hours are granted with this client: the grant function is closed to signed-in users, and the org is read from the team_projects row the route already checked. The connected-apps routes (/api/v1/apps, /tools, /run and /triggers) accept the same credential while the sandbox is running and its team_projects row is still of that team, then read the role of the opener in orgs_members, the team name and the opener's profile name, and allow only what that role allows a signed-in person. The reap cron also writes project_id and spent_by on the ai_request_holds rows of the minutes it just charged.",
    tables: ['cloud_sandboxes', 'cloud_sandbox_sessions', 'cloud_machine_projects', 'cloud_sandbox_flags', 'cloud_sandbox_reconciles', 'cloud_spare_machines', 'share_sessions', 'cloud_projects', 'team_projects', 'profiles', 'cloud_project_env', 'cloud_tarball_tickets', 'cloud_saved_work', 'billing_addon_subscriptions', 'credit_ledger', 'orgs', 'orgs_members', 'billing_subscriptions', 'ai_request_holds']
  },
  {
    path: 'src/lib/server/admin/collab-db.ts — collabDb (page /app/admin/stats/collaboration)',
    why: "Collaboration counts cover every org, so no org-scoped JWT can read them. The page layout checks the signed-in email against the ADMIN_EMAILS allowlist before any call. Read-only: it selects share_sessions, share_members, share_comments, orgs_invites, orgs_members and profiles columns (ids, roles, timestamps, and the profile email used only to match an accepted invite and to drop our own test account) and aggregates them in memory; the page only receives per-day counts and averages, never ids, emails or comment bodies.",
    tables: ['share_sessions', 'share_members', 'share_comments', 'orgs_invites', 'orgs_members', 'profiles']
  },
  {
    path: 'src/lib/server/ai-credits/ledger-db.ts — creditLedger (routes /api/v1/ai/v1/messages, /api/v1/ai/v1/chat/completions, /api/v1/billing/usage and /api/v1/org/billing/checkout/verify, the hourly /api/v1/billing/seats/reconcile cron)',
    why: "credit_ledger grants nothing to anon/authenticated for writes, so a member can never mint or spend credits. The metered model route runs after Bearer auth: the org is the caller's active org (activeOrgIdOf or the API key's org), never a request value, and it only calls the service-role function debit_credits, which serialises per org, never takes the balance below zero and takes a request id only once. Checkout verification and the hourly cron only call grant_checkout_credits for a Stripe Checkout Session that Stripe itself reports as paid, tagged app=feega, in payment mode, for a listed pack, and (for verification) tagged with the caller's own org; the grant is keyed checkout:<session id>, the same key the Stripe Sync trigger uses, so the two never add up. The monthly plans add three calls on the same client: org_credit_buckets (the month's credits and the extra ones), and, for an invoice that Stripe itself reports as paid for a subscription tagged app=feega, feega_kind=ai_credits, grant_monthly_credits (keyed invoice:<id>, the same key the Stripe Sync trigger uses, expiring at the invoice's period end) and revoke_monthly_credits (a refund takes back only what is left of that invoice's month, never the packs). The caller is the verify route (the org must equal the tag on the checkout), the plan-change route (the invoice Stripe just charged for that org's own subscription) and the hourly cron. It reads and writes nothing else. The global spend gate reads which teams hold purchased credit grants (org ids only, never amounts) and each AI debit's team, so spend covered by purchases is counted apart from what is given away. ai_request_holds grants nothing to anon/authenticated: tagHold records project_id and spent_by on a hold the server just reserved, and usageDb calls org_usage_by_person for GET /api/v1/billing/usage only after the route verified the caller's membership under their own RLS and filtered non-owner/admin callers to their own rows.",
    tables: ['credit_ledger', 'ai_request_holds']
  },
  {
    path: 'src/lib/server/site-edit/service-db.ts — scheduleDb (cron /api/v1/site-edit/schedules/run)',
    why: "A scheduled publish runs from a cron with no user and no JWT. The cron route checks the CRON_SECRET bearer, then claims the rows of site_schedules that are due with one UPDATE ... WHERE status = 'scheduled' (a second run finds none), and publishes each snapshot with the org's own GitHub connection after re-reading the org_sites row of that schedule's org and origin. It clears only the site_drafts rows that still equal the snapshot and records the outcome on the schedule row. org_id and origin come from the schedule row written by a signed-in member, never from a request.",
    tables: ['site_schedules', 'site_drafts', 'org_sites']
  },
  {
    path: 'src/lib/server/cloud/host-reaper.ts — reaperDb (cron /api/v1/hosts/reap)',
    why: 'A host unseen for 30 days is revoked by a cron with no user and no JWT. The route checks the CRON_SECRET bearer, then selects hosts that are not revoked and whose last_seen_at (or created_at, when never seen) is past the cutoff, sets revoked_at on each and tells the relay to close its room. It reads no other table and takes no org or id from a request.',
    tables: ['hosts']
  },
  {
    path: 'src/lib/server/telemetry/retention-handler.ts — purgeDb (cron /api/v1/telemetry/retention)',
    why: 'Anonymous usage rows older than the retention period are deleted by a cron with no user and no JWT, and usage_events grants nothing to anon/authenticated. The route checks the CRON_SECRET bearer and does nothing unless USAGE_RETENTION_PURGE is on. It only calls purge_usage_events with a cutoff computed on the server and a fixed batch size, which deletes the oldest rows below the cutoff and returns the count. It reads nothing and takes no request value.',
    tables: ['usage_events']
  },
  {
    path: 'src/lib/server/cloud/host-link-db.ts — linkDb (routes /api/v1/hosts/[id]/token and /api/v1/hosts/[id]/owner)',
    why: "A headless host (npx feega host) runs on the owner's machine for weeks and holds no Supabase session, so no JWT exists on this path. The caller proves itself with an ed25519 signature, made with the private key whose public half was registered at pairing, over the host id, the action and a timestamp that must be within a minute. The route reads the one hosts row of the id in the URL, checks the signature against that row's public_key, refuses a revoked host, an unpaired one and one with remote access off, and writes only last_seen_at, version and platform of that row, and upserts the host_projects row of that host with the names of its projects. org_id and the owner come from the row, never from the request. The owner route takes the same signature and answers one question for the host that signed it: is the account named by a one-minute grant (signed with a key the relay does not hold) or by an id the owner of this host, with remote access on, the host unrevoked and the owner still in the org. It reads the hosts row of the id in the URL and one orgs_members row of that host's org and owner, and writes nothing.",
    tables: ['hosts', 'host_projects', 'orgs_members', 'billing_addon_subscriptions', 'billing_subscriptions', 'credit_ledger']
  },
  {
    path: 'src/lib/server/routines/hook-db.ts — hookDb (routes POST /api/v1/routines/hook/[routineId], POST /api/v1/hosts/[id]/routines/hook and /events)',
    why: "An inbound routine webhook is sent by GitHub or another service with no Supabase session, and the headless host (npx feega host) that collects the queued events holds no JWT either. The hook route reads the one routine_hooks row named by the unguessable hook id in the URL, refuses the request unless its HMAC verifies against a secret derived from that id and the server's ROUTINE_HOOK_KEY (a replayed signature or delivery id hits a unique key and is refused), and only then inserts one routine_events row whose host_id and org_id are copied from the hook row, never from the request. The two host routes prove the caller with the ed25519 signature of the pairing key, over the host id, the action and a timestamp within a minute, and then touch only that host's routine_hooks and routine_events rows: registering a hook for a routine id, and claiming the host's undelivered events by setting delivered_at. Delivered events older than 30 days are deleted. Nothing is read or written for any other host or org.",
    tables: ['routine_hooks', 'routine_events', 'hosts']
  },
  {
    path: 'src/lib/server/app-events/app-db.ts — appDb (routes POST /api/v1/apps/events, POST /api/v1/hosts/[id]/routines/apps, cron GET /api/v1/apps/triggers/reconcile)',
    why: "Composio calls the events route from its servers with no Supabase session, and the headless host (npx feega host) that registers its app routines holds no JWT. The events route refuses the request unless the Composio signature verifies against COMPOSIO_EVENTS_SECRET and the timestamp is under five minutes old, then reads the one app_triggers row named by the trigger id in the payload: its org comes from that row, never from the request, and an event whose connection, trigger or user does not match the row is dropped. It inserts routine_events rows only for the routines of that org subscribed to that trigger (a repeated event id hits a unique key). The host route proves the caller with the ed25519 signature of the pairing key and replaces only that host's app_subscriptions rows. The reconcile cron walks the orgs that hold subscriptions or triggers and makes the app_triggers rows match what those subscriptions need. Nothing is read or written for any other org.",
    tables: ['app_subscriptions', 'app_triggers', 'routine_hooks', 'routine_events', 'hosts']
  },
  {
    path: 'src/routes/api/v1/billing/revenuecat — storeCreditsPort (route POST /api/v1/billing/revenuecat)',
    why: "RevenueCat calls this webhook from its servers when an app store credit plan is bought, renewed or refunded: no user and no JWT exist, and the grant and revoke functions of credit_ledger are executable by the service role only. The route refuses any request whose Authorization header is not the REVENUECAT_WEBHOOK_SECRET bearer, skips events whose store is Stripe, and only grants the credits of the three known store products to the org named in the event's app_user_id (a UUID; anything else is ignored). A grant is keyed by the store transaction id, so a repeated event adds nothing, and a refund revokes only what that grant gave and is still unspent. The org id comes from the secret-authenticated RevenueCat payload, never from a user request.",
    tables: ['credit_ledger']
  },
  {
    path: 'src/lib/server/telegram/links-db.ts — telegramDb (route POST /api/v1/telegram/webhook, cron /api/v1/telegram/notify, link tokens of POST /api/v1/me/telegram)',
    why: "Telegram calls the webhook with no Supabase session, so no user JWT exists: the caller is proven by the X-Telegram-Bot-Api-Secret-Token header against TELEGRAM_WEBHOOK_SECRET, and the cron by CRON_SECRET. A Telegram user is mapped to a Feega user and org only through a telegram_links row created by redeeming a single-use, 10-minute token (stored as a sha256 hash, deleted on use) that a signed-in user asked for in settings; the org and user come from that row, never from the message. telegram_link_tokens grants nothing to anon/authenticated, so the settings route inserts the hash with this client after openOrg named the user and org. To reach the user's host the bot does what POST /api/v1/hosts/[id]/attach does for that user, with the same checks: it lists the non-revoked hosts of the linked org, runs admit() with the user's orgs_members role and host_members row, and only then signs the relay ticket for that user and role (host_members is upserted for that user, profiles is read for the display name). Nothing is read or written for any other user or org. POST /api/v1/hosts/[id]/notify (an agent writing to its owner) proves the caller with the ed25519 signature of the pairing key, then reads only the telegram_links row of that host's org and owner, counts and inserts telegram_agent_sends rows of that host (max 10 an hour per project and agent), and sends one message to that row's chat.",
    tables: ['telegram_links', 'telegram_link_tokens', 'hosts', 'host_members', 'orgs_members', 'profiles', 'telegram_agent_sends']
  },
  {
    path: 'src/lib/server/push/push-db.ts — pushDb (routes POST /api/v1/hosts/[id]/push and POST /api/v1/me/push, cron /api/v1/push/receipts)',
    why: "A host pushes to its owner's phone with no Supabase session: the headless host (npx feega host) holds no JWT. The route proves the caller with the ed25519 signature of the pairing key, over the host id, the action and a timestamp within a minute, then reads the hosts row of that id and only the mobile_devices rows of that host's owner_user_id, never of a user or device named in the request. mobile_devices rows are written by users under RLS (own rows only); this client only deletes a device Expo reports as gone (DeviceNotRegistered, on the ticket or on the receipt). It counts and inserts mobile_push_sends rows of that owner (max 60 an hour) and reads those with an Expo ticket and no check yet, to read their receipts with the cron secret (CRON_SECRET). The message holds the agent name, the chat title and the kind of event, never code, prompts or file contents. POST /api/v1/me/push is the same push for a signed-in desktop app or editor: the caller is the Bearer user (openOrg), and the devices read are only that user's own, never a user named in the request, because mobile_push_sends grants nothing to authenticated and so the rate limit and the ticket log need this client. Nothing is read or written for any other user or org.",
    tables: ['hosts', 'mobile_devices', 'mobile_push_sends']
  },
  {
    path: 'src/lib/server/cloud-chats/service-db.ts — chatsDb (routes /api/v1/cloud-chats, /api/v1/cloud-chats/[id], /api/v1/cloud-chats/[id]/moved, /api/v1/cloud-pictures, /api/v1/cloud-pictures/[id], the opening routes /api/cloud/ask and /api/cloud/pictures, and the unused-picture cleanup of the /api/v1/cloud/sandbox/reap cron)',
    why: "cloud_chats, cloud_chat_turns and cloud_chat_pictures hold encrypted Cloud chat words and pictures answered without a machine and grant nothing to anon/authenticated so no caller can read ciphertext directly or bypass project privacy rules. Every route requires a signed-in bearer user and checks openProject (View to read, Edit to write, personal_of restricted to that owner, 404 for missing or invisible projects and chats); the opening routes prove the share-session opening token instead and take the person and project from that session. org_id is always taken from the resolved project row or session, never from the request. Only the author of a picture can upload, read or list it, and every missing, foreign, colleague or admin read answers the same not_found. Turns and pictures are encrypted per project with AES-256-GCM before storage using CLOUD_CHATS_KEY. The reap cron deletes only unused pictures older than a day.",
    tables: ['cloud_chats', 'cloud_chat_turns', 'cloud_chat_pictures']
  }
] as const;
