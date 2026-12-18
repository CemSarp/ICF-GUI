# Security design

Covers the app as of 0.8.0, including the GPU Workbench (ADR-040), the head node choice
(ADR-041) and the VPN hand-off to Tunnelblick (ADR-042). Decisions and their reasons are in [DECISIONS.md](DECISIONS.md).

## Threat model in one paragraph

The app runs as the student on their own Mac and talks to ICF only through macOS OpenSSH. We protect
the user's university password, their SSH trust decisions and the shared cluster. We assume the
network and the remote side may be hostile (MITM, injected prompts, malicious stderr/banners) and that
other software on the Mac may run as the same user but is not root.

## Authentication path

```text
Login form ──invoke(JSON, in-process)──▶ Rust (Zeroizing<String>)
                                            │ spawns, argv only, cleared env
                                            ▼
                     /usr/bin/ssh -F <gen cfg> -o ControlMaster=yes -o ControlPersist=no -N <head node>
                        │ ProxyJump child: ssh -W … edinburgh-jump  (inherits -F and env)
                        │ every prompt → $SSH_ASKPASS "<prompt>"   (SSH_ASKPASS_REQUIRE=force)
                        ▼
      askpass helper = this same executable in helper mode
                        │ UNIX socket <0700 session dir>/ap.sock
                        ▼
      Rust askpass server: uid check + peer pid must descend from our ssh master + nonce
        → strict prompt classifier → policy → answer | ask user | deny
```

- **Generated config** (`ssh/mod.rs::forced_config`): a `Host *` block placed *before*
  `Include ~/.ssh/config` (ssh_config is first-match-wins) forces `StrictHostKeyChecking ask`,
  `NumberOfPasswordPrompts 1`, `ConnectTimeout 20`, no agent/X11 forwarding, `ClearAllForwardings`,
  `PermitLocalCommand no`. It is passed with `-F`, which OpenSSH propagates to ProxyJump hops.
  Verified: a user config containing `StrictHostKeyChecking no` is overridden (real OpenSSH test).
- **No secrets in argv/env/files.** The ssh child gets a cleared environment plus `HOME`, `USER`,
  `LOGNAME`, `TMPDIR`, a fixed `PATH`, `SSH_AUTH_SOCK`, `SSH_ASKPASS*`, the socket path and a random
  nonce. The test suite records the fake ssh's full argv+env and asserts no password appears.
- **IPC.** The socket lives in a per-connection `0700` directory under the per-user temp dir. A peer
  is served only if (1) `getpeereid` uid equals ours, (2) its pid (`LOCAL_PEERPID`) descends from the
  ssh master we spawned, and (3) it presents the 256-bit nonce (constant-time compare). The socket
  and directory are removed when the attempt ends or on disconnect.
- **Prompt allowlist** (`ssh/askpass.rs::classify`): only `user@host's password:` and
  `(user@host) Password:` are passwords; only the OpenSSH "authenticity of host … fingerprint"
  question is a host-key prompt. Everything else (OTP, Duo, key passphrases, password change,
  CheckHostIP warnings, multi-line or odd text) is shown to the user verbatim and never auto-answered.
- **Hop binding.** A password prompt is auto-filled only if `user@host` matches exactly one hop
  resolved locally with `ssh -G`. Ambiguous or unknown hosts → manual prompt with a warning. The
  destination password is used for the gateway **only** if the user ticks "Use the same password".
- **One attempt per Connect.** Each hop gets at most one automatic answer; a repeated prompt for the
  same hop is denied, so a wrong password fails once instead of looping. After 3 failed sign-ins the
  app blocks Connect for 5 minutes. No background or automatic retries exist.
- **Head node (ADR-041).** The sign-in screen offers `icf` and `icf2`. The choice arrives as
  `headNode` and is accepted only if it is exactly one of `profiles::HEAD_NODES` (so it can never
  carry an ssh option or a second host), then saved as the profile's alias. Each head node has its
  own host-key decision and its own Keychain item (accounts are per `user@host`), so a password
  saved for `icf` is never sent to `icf2`. A custom alias under Advanced is validated as before.
- **Success** means: the control socket exists *and* the fixed probe (`id -un`, `hostname`, …) ran
  over it and returned the expected user. TCP reachability is never treated as success.

## Host keys

- Unknown key → modal with host, key type and the fingerprint from OpenSSH, plus a warning that it
  must be compared with a fingerprint published through a trusted channel. Default focus is
  **Reject**. The decision (host, fingerprint, time, accepted) is stored in the profile; OpenSSH
  itself writes `~/.ssh/known_hosts`.
- Changed key → OpenSSH aborts (`ask` mode fails closed); the app shows "host key has CHANGED" with
  recovery advice. There is no in-app override.
- `ControlPersist` is not used because it makes OpenSSH discard stderr (ADR-003), which would hide
  the changed-key warning.

## Keychain

- Generic-password items, service `local.icf-control-center.ssh`, account
  `<profileId>:<user>@<host>` (one per hop). Written only after a successful connection with
  **Remember** ticked (default off), read only during a user-initiated connection when a bound
  password prompt arrives, deleted by **Forget saved password** (confirmation dialog + backend
  `confirm` flag). Profiles store only the list of `user@host` entries that have an item.
- OTP/MFA answers are never stored.

## Other controls

- Tauri: every app command must be listed in `build.rs` and is granted in exactly one capability
  file. No shell, fs, http or opener plugin. CSP: `default-src 'self'`, no inline/remote scripts,
  `connect-src ipc:`; `freezePrototype`.

  | Capability | What it grants |
  |---|---|
  | `default.json` | Reads and local-only commands: connection, cluster, job preview/list/detail/logs/receipts, project browsing and preferences, file reads for the editor, environment discovery, VS Code status and launch, transfer picking and listing, workflow preview/monitoring, kernel preview, GPU Workbench task lists, run records and status reads, saving the handbook, full screen |
  | `job-mutations.json` | The only commands that change cluster state through SLURM or a session: `jobs_submit`, `jobs_cancel`, `session_send`, `workbench_run` |
  | `file-mutations.json` | Everything that writes a file on ICF or this Mac: `projects_mkdir`, `files_write/create/delete/rename/unpack`, `logs_clean`, transfers (upload, download, retry, discard), VS Code settings and connection sharing |
  | `kernel-mutations.json` | Starting and driving an interactive kernel (ADR-031) |
  | `terminal-mutations.json` | The head node terminal (ADR-039) |
  | `vpn.json` | Asking Tunnelblick to connect an installed VPN configuration (ADR-042) |
- Remote commands are fixed scripts sent on stdin to `sh -s`; nothing from the UI is interpolated.
  The one exception is the Terminal screen (ADR-039): an interactive login shell on the head node,
  reached with `ssh -tt` over the existing master (BatchMode, no new login, forwarding still off).
  What the user types is theirs and is not inspected; the library inserts text but never presses
  Enter. Its four commands are in their own capability, and it is unavailable in demo mode.
- Mux commands run with `BatchMode=yes` and without askpass/agent, so a dead session can never
  start a new login. A local `-O check` precedes each command.
- Output caps (2 MiB inventory, 64 KiB stderr), 15 s command timeout (60 s for the first probe
  after a new login, which ICF can be slow to answer), 30 s auth budget (time spent
  on user prompts excluded), ANSI/control/bidi stripping before display, React text rendering only
  (`dangerouslySetInnerHTML` is lint-banned).
- Disconnect / quit: `ssh -O exit`, kill the master's process group, delete the session dir.
  Startup sweeps session dirs whose owning app process no longer exists. Idle sessions close after
  30 minutes without commands. Batch jobs and external VS Code sessions are never touched; the app's
  own interactive kernel (ADR-031) is stopped first.
- No telemetry. Diagnostics in Settings redact usernames by default.

## V2: job submission, logs, cancellation

- **Separate capability.** `jobs_submit`, `jobs_cancel`, `session_send` and `workbench_run` are the
  only commands that change cluster state through SLURM or a running session; they are granted in
  `capabilities/job-mutations.json`, apart from the read-only set.
- **Identity** for all job operations comes from the authenticated probe (`id -un`, `$HOME`), never
  from the UI. `squeue -u <user>`; rows for other users are dropped (and counted).
- **Request validation** (`jobs/request.rs`, `deny_unknown_fields`): partition visible and not
  denied; GRES type present on a node in that partition; GPU/CPU/RAM within the largest such node and
  partition caps; wall time within `MaxTime`; job name `[A-Za-z0-9._-]`; paths absolute, inside
  `$HOME`, conservative charset (no whitespace, quotes, `$`, backticks, globs, `%`, `.`/`..`).
  Program arguments may contain anything printable and are single-quoted. Notices that need consent
  (unknown eligibility, multi-GPU, Interactive partition, sourcing a file outside home) must be
  acknowledged.
- **Exactly one submission per review.** `jobs_preview` stores the rendered script under a random id;
  `jobs_submit` removes it *before* sending, rejects duplicate client request ids, and runs under a
  mutation lock. The script is re-validated against the newest snapshot, then sent in a quoted
  heredoc to a single `sbatch --parsable`. On ICF the same command first resolves the working
  directory, program, venv and setup file with `readlink -f` and refuses anything outside `$HOME`
  (symlinks included) — nothing is submitted if a check fails.
- **Uncertain outcomes.** If the connection drops or times out after the submission step started, the
  receipt is marked *uncertain* and nothing is retried. Each job carries `--comment=icfcc-<tag>` so
  the user can reconcile (search own jobs) explicitly. A receipt is written *before* sending, so a
  crash mid-submit also reads as uncertain.
- **Cancellation.** Requires a token issued by `jobs_get_detail` (only for own, cancellable jobs; 10
  min TTL; constant-time compare; single use) plus a confirmation dialog. On ICF the same command
  re-checks `squeue -j <id> -o %u|%T` and runs `scancel <one validated id>` — never `-u`, ranges,
  wildcards or `scontrol update`. The UI says *Cancellation requested* until SLURM shows it.
- **Logs.** Paths come from `scontrol show job` (or this app's receipts), placeholders are expanded
  conservatively (`%j %A %a %x %u %%` only). On ICF the file must resolve inside `$HOME` and be owned by
  you. Reads are bounded (64 KiB per request, incremental by byte offset, rotation detected) and
  rate-limited per stream (5 s); text is stripped of ANSI/OSC (including terminal hyperlinks) and
  control characters and rendered as plain text.
- **Evidence.** Generated remote scripts are executed in a real `sh` with stub
  `sbatch`/`squeue`/`scancel`/`python3` (`jobs/tests.rs`): payloads such as `$(touch PWNED)`,
  backticks and `'; rm -rf /` arrive as literal argv, `sbatch` receives byte-identical script text,
  symlinks out of home are refused, and `scancel` receives exactly one id.
- Closing the app or disconnecting never cancels jobs.
- **GPU sessions (ADR-038).** A session is an ordinary reviewed batch job; it has no listener, port or
  token. `session_send` drops one block of the user's own commands into the session's `inbox/` on
  NFS: only for a session receipt of this Mac and user, only while `squeue -j <id> -u <user>` says
  RUNNING (checked on ICF in the same script), through a quoted heredoc with a random delimiter
  checked against the text (nothing is expanded on the login node), written beside the inbox and
  moved in so a half block is never run, under the mutation lock, never retried. Blocks run on the
  compute node as the user, like the job itself. The session ends by itself after 5–240 idle
  minutes or at its time limit.

## GPU Workbench (ADR-040)

- **What a task is.** A development task is shell text the user typed (or accepted from a suggestion
  after seeing it), stored locally in `projects.json` per profile + remote user + project. It runs only
  when the user presses Run (or ⌘↩ / Save & run), only inside that user's own running GPU session on a
  compute node, never on the login node, never during rendering, refresh, project opening or startup.
- **No new execution path.** `workbench_run` (job-mutations capability, like `session_send`) takes a
  task **id**, not text: Rust loads the stored task, validates it again, and builds the block as
  `cd -- '<project>/<folder>'` (validated relative folder, single-quoted) followed by the stored
  command. It goes through the ADR-038 send path: receipt from this Mac, the session's folder must be
  the project folder, `squeue -j <id> -u <user>` must say RUNNING on ICF, random-delimiter quoted
  heredoc (nothing expanded on the login node), mutation lock, never retried. A transport failure is
  recorded as Unknown, not resent.
- **Status from files, not text.** A run's outcome is read from `done/<id>.rc` in the session folder
  (resolved inside `$HOME`; the log file must be owned by the user, as for all logs), so output that
  prints a fake `@@icfcc-block … rc=0` line cannot turn a failure into success. Reads are bounded (64
  KiB, by offset), rate-limited (1 s per run in Rust; 2–10 s in the UI, visible window only), and make
  no SLURM call. Text is sanitised by the existing log reader and rendered as plain text.
- **Discovery is read-only.** Suggestions come from reading `Makefile`/`pyproject.toml`/`setup.cfg`
  with `files_read` and a static parser; `make` and scripts are never executed to find them, and
  `install`/`setup…`/`deploy`-style targets are never suggested.
- **Local data.** Tasks and the last 30 runs per project (no output) live in `projects.json` (0600,
  atomic write). The task editor tells users not to put secrets in commands; the app never adds any.
  An unreadable `projects.json` is kept aside as `projects.json.corrupt-<ms>` rather than overwritten.
- **Allocation.** The Workbench never submits a job: *Start GPU session* opens New job, where the exact
  script is reviewed and submitted once. *Stop session* uses the token-checked `jobs_cancel`.

## V3: projects, VS Code, transfers, training workflows

- **Capabilities.** New reads/launches are in `default.json`; every command that writes a file is in
  `capabilities/file-mutations.json` (see the table under *Other controls*). Workflow submission has no new mutation
  command: it goes through `jobs_submit` (job-mutations). `tauri-plugin-dialog` is registered for Rust
  only; the webview has no dialog permission.
- **No new remote code path.** Every V3 remote operation is a fixed script on stdin to `sh -s` over the
  V1 master (BatchMode, no askpass). User values are validated and single-quoted; file contents (VS
  Code settings) and the job script travel in quoted heredocs whose random delimiter is checked against
  the content. `sftp` runs over the same master (`-S <same ssh> -F <generated config>`, BatchMode).
- **Paths.** Browsing: absolute, printable, no `.`/`..`/empty segments, re-resolved on ICF (`cd -P`,
  `readlink -f`) and refused outside the canonical home — symlinks included. Anything used in a job,
  sftp batch or `#SBATCH` line: the V2 conservative charset. Remote file names the app creates:
  `[A-Za-z0-9._+-@=,]`, no leading `.`/`-`. Writes never overwrite: `mkdir` (no `-p`) fails on existing
  names, uploads publish with `ln`, run folders are per job id, outputs are renamed into a fresh folder.
- **Archive extraction** happens only on the compute node, inside the job's private scratch, after a
  full validation pass (ADR-015). Tested with traversal (`../`, absolute, Windows drive), symlinks and
  hard links out, devices, FIFOs, duplicates, zip symlinks, encrypted zip members, gzip/zip bombs,
  truncated archives, too little space and a pre-existing destination.
- **Deletion the app does by itself** is limited to: its own job scratch directory (re-verified
  pattern, real dir, not a symlink, owned by you), its own `.icfcc-part` files (never through
  symlinks), its own download archives in `~/.icfcc-archives`, and archives it packed in its cache.
  It never deletes shared caches (`HF_HOME` in `/home` is left alone) or other jobs' scratch.
- **Deletion you ask for (ADR-032).** **Delete** in the folder browser removes one entry after a
  confirmation that says it cannot be undone. The script re-resolves the folder inside home and
  deletes only if the entry is still the kind the listing showed (a link is removed, never its
  target; `rm -rf` does not follow links). **Job logs → Delete old logs** removes only real
  `slurm-<id>.out/.err` files directly in an `icfcc-run` folder older than the chosen days, after a
  confirmation; a running job's log is never old.
- **Rename and Unpack (login node).** Rename stays in the same folder and never replaces an existing
  name. Unpack extracts into a fresh hidden `mktemp -d` folder next to the archive with `tar`/`unzip`
  (which drop leading `/` and refuse `..`), then moves the result to a name that does not exist yet;
  on any failure the temporary folder is removed. The archive is kept. Large datasets belong in a
  training workflow, which validates and extracts on the compute node (ADR-015).
- **Folder downloads (0.6.0).** The folder is packed on ICF into `~/.icfcc-archives/<id>.tar.gz`
  (temp name first), downloaded over the master, and accepted only if its SHA-256 matches the remote
  file. It is unpacked with `/usr/bin/tar` (cleared environment, fixed `PATH`) into a new 0700
  scratch folder next to the destination; libarchive strips leading `/`, refuses `..` and does not
  extract through links. The result is moved into place only if the destination still does not
  exist; nothing on the Mac is overwritten.
- **Handbook export.** **Save as Markdown…** writes the bundled handbook (fixed content) where the user
  chooses in the macOS save panel, which asks before replacing a file. Nothing is sent anywhere.
- **Login node.** Interpreter discovery runs `python -I -c` that prints the version and *package
  metadata* (no `import torch`), with a timeout. GPU compatibility is checked only by a short SLURM job
  (GPU smoke test). Upload verification runs `nice sha256sum` on the uploaded file once.
- **VS Code** is started with argv only and a cleared environment (no askpass variables, no passwords);
  it authenticates on its own. `~/.ssh/config` is never modified; a suggested block is shown instead.
  `.vscode/settings.json` changes need a preview, a matching SHA-256 at write time, and make a backup.
- **VS Code connection sharing (opt-in, ADR-028).** VS Code's `ssh` multiplexes over the app's master
  through a control-socket link in the per-user private `$TMPDIR`, reachable only by the same macOS
  user, exactly like the app's own commands. No password, token or askpass is given to VS Code. The
  only files written are the app-managed ssh config (0600) and one reviewed, hash-checked and backed-up
  key in VS Code's local `settings.json`. Host-key checking is unchanged: the master verified the keys,
  and the fallback login (app not connected) verifies them normally.
- **In-app editor (ADR-029).** Reads and writes are fixed scripts on stdin. Only regular files inside
  the canonical home are allowed: symlinks are refused, and the folder is re-resolved on ICF. Content
  travels base64-encoded (it cannot end the heredoc). Saves are atomic, keep the mode, and are refused
  when the file changed since it was opened. File text is rendered by CodeMirror as text, never as
  HTML. Notebook Markdown and HTML outputs are converted to a whitelisted element tree in the app
  (never inserted as HTML): raw HTML stays text, scripts/styles/attributes are dropped, links never
  navigate the app, and images are only `data:` URLs (raster types, or SVG through `<img>`, which runs
  no script). The CSP still allows only `img-src 'self' data:`.
- **Local files** come only from native dialogs owned by the backend (opaque tokens to the UI). Folder
  packing refuses links that leave the folder and special files. Downloaded data goes to a partial file
  opened with `O_NOFOLLOW` and is renamed only after its SHA-256 matches the remote file.
- **Concurrency.** One transfer at a time (semaphore); retry refuses running transfers; settings writes
  compare hashes; the wizard and `jobs_submit` keep the V2 single-submission guarantees.
- **Interactive kernels (ADR-031, experimental).** No notebook server, port forward, localhost
  listener or token: `kernel_start` runs one reviewed fixed script over the existing master, which
  `exec`s one `srun` on an Interactive partition (checked in Rust); ipykernel talks to the relay over
  IPC sockets in a private 0700 directory on the node, and its key never leaves the node. The five
  commands that start or drive a kernel are in their own capability, `kernel-mutations.json`. One
  reviewed preview starts at most one kernel, and one kernel runs at a time. Every way out releases
  the GPU: Stop, closing the notebook (asked first; other tabs keep it), Disconnect/quit, 30 minutes without a cell run,
  the wall time, SIGTERM, or the SSH session dropping (stdin EOF). If the job outlives a Stop, the app
  runs the owner-checked `scancel` for its id. Code sent to the kernel is the user's own cell text and
  runs with their account, like a batch job; it is capped at 1 MiB per cell and is never logged.
  Batch notebooks still run inside the normal workflow wrapper.
- **Compiled cells and editor runs (0.5.0).** CUDA/C++/C cells and the editor's Run on GPU add no
  backend command, capability or remote script: they are kernel code like any cell. The driver
  compiles with an argument list (no shell) in a private 0700 `mkdtemp` it always removes, runs the
  binary as the user inside their allocation, and kills it on Interrupt. A kernel can be started only
  for a notebook or a `.py/.cu/.cpp/.cc/.cxx/.c` file inside home (checked in Rust and again on ICF).
- **Storage limits are stated, not hidden.** `/home` is NFS and not backed up; scratch is node-local and
  deleted at job end; nothing survives a node failure unless it was synced to `/home` first.

## Verification status

| Matrix row (V1 plan M2) | Evidence | Status |
|---|---|---|
| Correct key/agent | real OpenSSH + local sshd (`backend/tests/real_openssh.rs`), fake ssh | ✅ |
| Password to one hop / distinct passwords per hop | scripted ssh (`backend/tests/auth_flows.rs`) | ✅ simulated |
| Wrong password, no loop | scripted ssh | ✅ simulated |
| Cancel mid-prompt, cleanup | scripted ssh: process killed, dir/socket removed | ✅ |
| Unknown host key gate | **real OpenSSH 10.3**: prompt on both ProxyJump hops, real fingerprint | ✅ |
| Changed host key fails closed | **real OpenSSH 10.3** | ✅ |
| OTP/MFA not stored | scripted ssh | ✅ simulated |
| Reconnect with remembered password | scripted ssh + in-memory store; real Keychain round-trip test | ✅ |
| Forget credential | UI test (confirmation) + Keychain delete test | ✅ |
| Real ICF connection, read-only inventory | performed by the user on 2026-10-16 (screenshots) | ✅ |
| Real ICF job submission | user-approved smoke test on 2026-10-16: job 3680123 (Teaching, 1× RTX 2080 Ti, 2 CPUs, 4 GB, 5 min) Accepted → COMPLETED 0:0 on `opencast`; stdout read in-app. An earlier ICF-Free attempt was cleanly rejected by sbatch (account/partition), no job created | ✅ |
| Real ICF job cancel | not run; needs a separately approved job | ⏳ pending |
| V3 wrapper on a real shell (bash 3.2) | executed in a sandbox node: happy path, failure, sync failure, 13 malicious archives, scratch collision/full, env failure, outside-SLURM refusal, USR1 time-limit signal | ✅ |
| V3 sftp transfers | **real OpenSSH 10.3 + local sshd**, through the app's master: upload, verify, no overwrite, `reput` resume, corrupted partial rejected, download, dead master | ✅ (opt-in test) |
| V3 VS Code launch | fake VS Code bundle: argv exact, environment clean; detection on this Mac's real install read-only | ✅ |
| V3 on ICF (scratch, staging, GPU, copy-back) | prepared GPU smoke test; needs explicit approval | ⏳ pending |
| GPU session send path | real `sh` with stub `squeue` (`jobs/tests.rs`): not sent unless RUNNING, `$(touch PWNED)` stays text, blocks in order; used on ICF with 0.5.1 | ✅ |
| GPU Workbench run path | the real session loop in `bash` (`jobs::tests::workbench_task_runs_*`): stored task only, quoted `cd`, a forged `@@icfcc-block … rc=0` changes nothing, exit code from `.rc`; UI: one send per double-click, nothing sent after a failed or conflicting save | ✅ simulated |
| GPU Workbench on ICF | 2026-11-13, job 3716757: tasks run in the session with exit codes, ~3 s pickup | ✅ |
| Workbench edge cases on ICF | interrupted session, deleted session folder, pre-0.7.0 session | ⏳ pending |
| Head node choice | Rust rejects anything but `icf`/`icf2` (incl. `-oProxyCommand=x`, `icf2;id`); scripted ssh connects to `icf2` with its own host-key prompt | ✅ simulated |
| Sign-in through `icf2` on ICF | not yet observed | ⏳ pending |

A non-root `sshd` cannot produce password prompts, so the password rows rely on OpenSSH's documented
prompt formats (unit-tested strings) until the manual ICF check is done. If the real Informatics
prompts differ (e.g. no `(user@host)` prefix on keyboard-interactive), the app will fall back to
asking the user manually rather than auto-filling; that is safe but less convenient, and the
classifier would be extended after observing the real prompt text.
