# Albab examination portal

Use Node.js 24 and npm. Run commands from this directory. Keep the project directory private. Only the built dist directory is public.

## Try it locally

Run `npm ci` on a fresh checkout and `npm run local` to build and launch a local MongoDB replica set and the web service. The first run may download MongoDB 8.3.16. Keep ports 4173 and 27932 free. Open http://localhost:4173 on this computer. The local database uses .local/db and is for practice only.

1. Open .local/access.json privately. Share **only EXAM_CODE** with a test student. The other two fields are administrator secrets.
2. Scan .local/admin.png privately with an authenticator app. Use ADMIN_PASSWORD and the current six-digit code at http://localhost:4173/admin. Use a fresh code if signing in again. A new admin login replaces the old session.
3. In a separate browser profile, enter a name, registration number and the common code on the student page. Wait for the admin to select Start exam. Press Start exam on the student page to request fullscreen. Use separate devices for supervision or expect warnings when changing tabs.
4. Try editing and reconnecting. Only Saved confirms a server acknowledgement. If offline, keep the original tab open until synced. Reloading offline needs a connection to restore the page. Clearing site data or losing the original device can lose unsynced work.
5. The admin can enable cameras, then click View next to one active writer. The student browser prompts for permission. Stop viewing before switching off supervision. A student can deny access. Show the monitoring notice and agree on access and retention with participants before using real data.
6. End exam permanently closes this paper after confirmation. Review each submission and compare late changes with the copy at closure. Treat late changes as unverified. Admins should independently verify device requests before approval and ask the student to sync first.

## Prepare a new exam

Stop the service. Edit paper.json, give each sitting a fresh unique id, and replace the practice title, instructions and questions. Keep 1–50 questions. Each answer allows 30,000 UTF-16 code units. The server pins the exact paper file and code to the ID. Use a fresh ID even for a repeat rehearsal. Do not edit an active paper. Change the Brand component in main.tsx for the official logo. Rebuild after UI changes. Restarting with the same ID resumes its state. No past attempts are erased by selecting another ID.

## Database modes

- `npm run local` always uses the local practice database.
- `npm run connected` runs the portal on localhost using the **actual database** configured in .env and your local credentials. Starting this mode initializes the exam and indexes. Use the correct paper ID and keep the same credentials across restarts. Use only one instance.
- `npm start` uses the configured database and requires all hosting settings below. It reads .env if available. Both MONGODB_URI and MONGO_URI are supported. Set only one.
- `npm run build && npm run test:connected` uses a unique temporary database on the configured cluster, runs synthetic tests and removes the two temporary collections. Requires permission to create databases and drop those test collections. Run outside real exams because it shares cluster resources.

The browser saves edits locally and sends pending changes every five seconds when active. Immediate saves also occur on reconnect, supervision events and submission. Acknowledgements omit answer text. Per-session queues preserve order while allowing different students to save concurrently.

## Tests

Run `npm run build && npm test` on a machine with Google Chrome. Tests launch an isolated MongoDB replica set and Chrome with fake media. Port 4197 must be free. The tests use a synthetic paper session and leave practice data untouched. npm audit --omit=dev checks reported dependency advisories.

## Hosting for remote students

Use a single long-running Node process. Run npm ci, npm run build, then npm start with the following settings injected by your host. Never upload .local, tests, secrets or paper.json to a public static directory. The server must have private read access to paper.json.

| Setting | Value |
|---|---|
| MONGO_URI | Private TLS MongoDB replica set URI including a dedicated database name. Use a restricted database user. |
| ORIGIN | Exact public HTTPS origin without a trailing slash |
| ADMIN_PASSWORD | Unique high-entropy password, at least 16 characters |
| TOTP_SECRET | Random Base32 secret, at least 24 characters. Enroll privately with a standard 6 digit, 30 second SHA1 authenticator. |
| EXAM_CODE | Random shared exam code of at least 8 characters. Rotate for every sitting. |
| HOST, PORT | Defaults are 127.0.0.1 and 4173 |
| TRUST_PROXY | Set to 1 only for a trusted loopback reverse proxy that replaces forwarded headers |
| TURN_URL, TURN_SECRET | Comma-separated TURN relay URLs and the private shared secret for a TURN REST credentials service. Required for reliable camera viewing on restrictive networks. |

Terminate HTTPS at a trusted proxy, forward WebSocket upgrades on /socket.io/, bypass caching for /api/ and restrict direct access to the Node and database ports. Do not use multiple replicas of the Node app. It serializes commands in one process and holds connected clients, pending transfers and the admin session in memory. After a restart the admin must sign in again and pending device requests must be repeated.

Keep server time synchronized. Set up encrypted backups, restore testing, a deletion date for student data, and alerts for database errors, save latency and dropped connections. Avoid recording secrets, names or answers in access logs. Limit access to the admin device. Run a rehearsal over real networks with 45 clients, including Android and iPhone, a camera relay, offline recovery and simultaneous submission. Check the 95th percentile online save time against the two-second target. Local test timings do not establish hosting capacity.

## Security boundaries

Fullscreen is requested through a user action. The browser can report page visibility and fullscreen changes but cannot prevent OS shortcuts or guarantee reporting of forced closures. Warning events and offline timestamps come from the browser. The server enforces reported locks and preserves the original submitted answers, but cannot prove offline writing times. A shared code and unverified registration number cannot establish identity. Live camera viewing is video-only and the application does not record it. Mobile permissions and camera support vary.
