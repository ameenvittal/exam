# Albab exam portal

## Deploy on Vercel

1. Select this folder as the project root. Choose Next.js and Node.js 24. Disable the old Vite output directory override (dist), custom build commands and any dashboard rewrites. Let Vercel use the Next.js defaults. Deploy the entire project including app/api, server.js, gateway.js, relay.js and paper.json. Do not upload static files alone.
2. Add the environment variables below in Vercel Project Settings. Set separate values for Preview and Production, with a different database for Preview. Never add a NEXT_PUBLIC_ prefix or commit .env, .local or MongoDB credentials. Redeploy after changing variables.
3. Set up a dedicated MongoDB database user with read/write and index creation access to that database. The cluster must support transactions. Allow your deployment's database traffic through MongoDB network controls. Prefer restricted fixed egress or a private connection. Use a nearby database region when possible. The Vercel function runs in Mumbai (bom1).
4. Test on a preview domain with its own database. Check student login, admin login, Start, saving, transfer, camera viewing from a different network, offline recovery, and End. End closes the exam and automatically submits unfinished attempts. Reopen restores those attempts with saved work, leaving voluntary submissions final. Use a fresh ID for the real exam.

| Variable | Value |
|---|---|
| MONGODB_URI | MongoDB connection string with a database name. MONGO_URI is an alternative. Set only one. |
| ADMIN_PASSWORD | Unique high-entropy password, 16 or more characters. The admin uses only this password at /admin. Two simultaneous sessions are supported. A third login revokes the oldest session. Logout affects only that browser. One admin at a time can monitor the entire grid. Sessions expire after eight hours. |
| EXAM_CODE | Student code. At least five characters, preferably a long random value. Set it before Start. The code is pinned at Start. |
| ORIGIN | Exact HTTPS site origin, without a trailing slash. Set this explicitly for custom domains and preview URLs. If omitted, the request host is used. Use one canonical origin. |
| TURN_KEY_ID and TURN_KEY_API_TOKEN | The ID and secret of one active Cloudflare Realtime TURN key. Only the authorized participants get short-lived credentials. If unavailable, the camera tries a direct connection. |
| TURN_URL and TURN_SECRET | Optional alternative for a compatible shared-secret TURN server. |

Never share ADMIN_PASSWORD with students. The public page has no admin link. The admin URL still requires authentication. Only EXAM_CODE should be given to students.

## Run locally

Use Node.js 24, npm ci and a private .env. Both development commands serve http://localhost:4173 and http://localhost:4173/admin. They override ORIGIN locally.

- npm run local starts an isolated local MongoDB replica set. Local practice data persists in .local/db.
- npm run connected uses the database in .env, including real student records. Avoid a second local instance connected to production during a real exam.
- npm start serves a prebuilt application using the supplied environment and ORIGIN.

The elimination round uses a single four-part essay in paper.json. Finish the practice sitting before switching deployments. Set a new unique paper ID whenever the paper changes or a new sitting is required. Restarting does not reset a sitting. Limit each answer to 30,000 UTF-16 units and the combined JSON answers to 1.8 MB.

## Candidate registration

Student login takes a registration code and shared exam code. The name comes from the private rosters collection. An unknown registration code cannot create an attempt. Access codes are case insensitive, the exam code is case sensitive.

The elimination round copies the practice-01 roster once if it has no roster yet. Attempts stay separate. Check the list in /admin before starting. Under Candidate list, search, add, edit or remove candidates. A joined candidate’s name can be corrected without losing work. Changing an in-use code requires resetting the attempt first. Delete candidate removes their registration even after closure. If they have joined, type their registration code to confirm permanent deletion of their attempt and answers as well.

Reset attempt asks for confirmation and permanently clears that attempt, including submitted work, warnings and device approvals. The registration remains available for fresh sign-in. The admin action log remains. Individual resets also work after closure. Clear all attempts is available while waiting or closed. Type CLEAR followed by a space and the displayed count. This permanently deletes the attempts for the current paper and preserves the roster. A changed list requires a new confirmation.

The Attempts tab shows first sign-in, elapsed minutes (including pauses, offline time and any interval before reopening), first start, last contact, last save, submission, word count, revisions, device changes and flags. Older records use approximate creation time for sign-in. Missing data is shown as a dash. Review includes the saved response, incidents and recent messages.

Pause prevents saves and submission for that candidate while the exam is open. Unsynced edits stay on the device until resumption or closure. Private messages and pauses reach connected browsers on their next poll. Offline browsers cannot receive commands until they reconnect. The last ten messages remain with the attempt. Resume does not override a violation lock.

For a new paper without a roster, run `pdftotext -layout "/path/to/candidate-list.pdf" .local/roster.txt` after creating the private .local directory. The PDF must use the Program Code and Name layout and UA followed by three digits. Check the extracted list and run `npm run roster` from a trusted machine with the intended MongoDB URI. The roster is inserted once per ID. A conflicting list is rejected. Never put this file in Git, the public directory or the Vercel build. Local practice mode can import the private text file into its own database.

## Tests

Run npm run build first. Tests use Google Chrome with simulated video and two independent instances of the Vercel handler. One instance is replaced during the run.

- npm test uses a temporary local MongoDB replica set.
- npm run test:connected creates a uniquely named temporary database on the configured cluster. It requires permission to create and remove test collections. The test never selects the configured live database name. Run outside real exam times because it shares cluster resources.
- npm audit --omit=dev checks published runtime dependency advisories.

## Operations

The browser saves each edit locally and sends pending changes every five seconds during active use. Idle requests retrieve compact status. MongoDB checks the session, lock, revision and submission state on each write. Finalization runs in a transaction. Late offline work relies on device timestamps, which cannot prove when an answer was written. Compare flagged submissions with the originals.

During an open exam, select Monitoring and enable cameras. When cameras are enabled, candidates must enable their camera to start. Losing capture blocks writing until the track recovers or the candidate retries. The camera stays on across admin tab changes. Leaving Monitoring stops transmission after polling, while the local video track stays active until submission, camera disablement, exam closure or page exit. A reload or a revoked permission may require another browser prompt. The server checks reported camera state at start and submission. A browser cannot attest that a physical camera is genuine. A video network failure alone does not prevent writing. A disconnected grid expires after 20 seconds plus student polling time. Reconnect all starts a fresh session. Grid video has no audio and targets a maximum of 8 fps and 100 kbps per sender where supported. Browser performance, network capacity and relay availability affect how many feeds play smoothly. Use a desktop for the grid and rehearse with the actual networks. The cameraSignals collection holds connection metadata with an eight-hour TTL.

The dashboard refreshes approximately every two seconds. Student controls can take a polling interval plus network time to appear. Camera supervision uses short-lived signaling in MongoDB and WebRTC video. No video or audio is recorded by the service. Monitor server errors, connection count and latency, set a retention period and test backups before collecting real student data.

Fullscreen cannot block OS shortcuts, and browser visibility events cannot detect every departure. A shared code does not establish identity. Independently verify device requests. Students should sync before transferring. Clearing site data, losing the device or switching devices can lose unsynced edits.
