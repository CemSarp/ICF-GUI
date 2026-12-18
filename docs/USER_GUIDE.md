# User guide

The [handbook](HANDBOOK.md) is the complete reference (every screen, setting and message, and the MLS
course recipes); it is also inside the app (**Handbook** in the sidebar) and can be saved as Markdown for an
AI assistant. This guide is the shorter walkthrough.

## Connecting

**No SSH config needed.** If `icf` is not set up in your `~/.ssh/config`, the app connects through the
Informatics gateway (`student.ssh.inf.ed.ac.uk`) automatically, as the UUN you type. Just choose
*Username and password*, enter your UUN and password, tick *Use the same password for the gateway and
ICF* if they are the same, and verify both host keys on first connect. An existing `Host icf` entry or
a jump host typed under *Advanced* always takes precedence.

1. Open **ICF Control Center**. Pick the **Head node**: `icf`, or `icf2` if `icf` is down. The first
   connection to `icf2` asks you to verify its own host key. If you use `~/.ssh/config`, add a
   `Host icf2` block (a copy of `Host icf` with `HostName icf2`).
2. Choose a sign-in method:
   - **Use existing SSH config / agent** (recommended if `ssh icf` already works in Terminal with keys).
   - **Username and password**: enter your UUN and the password for the ICF login host. If the gateway
     (`student.ssh.inf.ed.ac.uk`) needs a password too, either type it under *Advanced → Gateway
     password*, tick *Use the same password for the gateway and ICF*, or answer the prompt when it
     appears.
3. Optional: tick **Remember password in macOS Keychain**. It is saved only after a successful login.
4. Click **Connect**. Prompts from SSH appear as dialogs:
   - **Verify host key** (first connection to each host): compare the fingerprint with one published by
     Informatics before clicking *I verified it*. If unsure, click *Reject and stop*.
   - **One-time codes / other questions**: answer manually; they are never saved.
5. The first sign-in after a while can take up to a minute: ICF starts your login session during the
   first command. **Cancel** stops the attempt immediately. After 3 failed sign-ins the app pauses sign-in for 5
   minutes to protect your account from lockout.

**Off campus you need the VPN.** The Informatics gateway only answers through the School VPN or the
University VPN. If it doesn't answer, the app says so before sending any password and offers
**Connect VPN and sign in**: it asks Tunnelblick to connect, waits, and signs you in with what you
typed. Set up once: install [Tunnelblick](https://computing.help.inf.ed.ac.uk/openvpn-mac-os) and
drop the School's OpenVPN configuration on its menu bar icon. Tunnelblick asks for your VPN password
(`<UUN>/ovpn` and the password you set for it) and keeps it; this app never sees it. macOS asks once
whether the app may control Tunnelblick. On another VPN already? Connect it and click Connect again.

**Explore demo data** shows synthetic data (yellow *DEMO MODE* banner) without connecting.

## Start

**Start** (top of the sidebar, and the first screen) is for when you are not sure what to do next.
It shows the **next step** with one button, a checklist of **GPU milestones** (choose a project,
check that a GPU works, run your code, read the output, and three optional ones), your progress,
and the GPU types with the most potentially free GPUs right now. The milestones come from what the
app already keeps on your Mac (recent projects, job receipts, runs, transfers); reading a log and
starting a kernel are remembered when you do them. Nothing extra is asked of ICF.

### Running course code (example: a CUDA homework)

1. **Projects** → open the homework folder. Each `.py`, `.sh`, `.sbatch`, `.cu` or C/C++ file has a
   **Run** button; **Run on a GPU** at the top uses the folder itself.
2. **Run** on a course batch file such as `run_asr.sbatch` opens New job with its partition, GPU,
   CPUs, memory, time and commands taken over, running in that folder. Its `#SBATCH --output` is not
   used (the output is `icfcc-run/slurm-<job id>.out` in the folder), and `cd "$SLURM_SUBMIT_DIR"` is dropped because the job
   already starts in the folder.
3. Or choose **Commands** and type what the instructions say (`make`, `make test1`,
   `./run.sh --cuda task1`). **+ CUDA 12.8**, **+ Conda environment** and **+ Show the GPU** add the
   usual setup lines (`export PATH=/opt/cuda-12.8.0/bin:$PATH`, `conda activate <name>`, `nvidia-smi -L`).
4. **Review script**, submit, then **Open job** → **Load log** (tick *Follow*) to watch it run.

## Reading the dashboard

**Cluster** (sidebar) has two tabs. **Overview** shows the fleet numbers and one card per partition:
a ring of its free GPUs, its time limit, nodes and GPU types, **New job here** and **See nodes**
(opens the Nodes tab filtered to that partition). **Nodes** lists every node with its state, GPUs, CPUs and
memory, with search and filters; click a node for its details.

| Symbol | Meaning |
|---|---|
| ○ green | Potentially free — the scheduler reports these GPUs unallocated. Not a reservation. |
| ● yellow | Allocated by SLURM (not necessarily busy). |
| ✕ red | Unavailable: node down or draining. |
| ? hatched | Unknown: the scheduler did not report allocation; never treated as free. |

- Each physical node is counted once even if it belongs to several partitions; partition rows can
  therefore add up to more than the fleet total. A partition's ring counts full GPUs only.
- MIG slices (e.g. *H200 3g.71gb*) are listed separately from full GPUs.
- *Visibility does not imply eligibility*: the scheduler decides which partitions accept your jobs.
- *Data stale* means the last refresh failed or the data is old; the last good data stays visible.

## Requesting a GPU (batch jobs)

**New job** (sidebar, or *New job here* on a partition in Cluster) starts with one question, **What
do you want to run?**, as five tiles. You choose things rather than type them: the file, the GPU and
the time are buttons and tiles. Arguments and a setup file are under **More options**, which opens
by itself if one of its fields has a problem. Switching answers keeps what you entered.

| Answer | What runs |
|---|---|
| **Python script** | A `.py` file. Tick **Managed training** for a [training workflow](#training-workflows) (datasets staged to scratch, checkpoints, results copied back). |
| **Shell script** | A `.sh` file with bash. |
| **Commands** | The lines you type, like a terminal on the GPU node. |
| **GPU session** | Keeps one GPU: setup lines run once, then you send command blocks from the job's page in My Jobs. Ends by itself when idle. |
| **Notebook** | A notebook run top to bottom (a training workflow). |

1. **Choose script** (or *Choose notebook*) opens your ICF home; click **Choose** next to the file.
   The job runs in that file's folder, shown as *Runs in ~ › projects › hw1*; click a folder in that
   trail to run from there instead (for code that expects its project root). The job name follows
   the file (`train.py` → `train`) until you change it. A `.ipynb` always runs as a Notebook.
   - **Python environment**: filled in from the project the file is in, if you opened that folder in
     **Projects** and chose an environment there (*From your project …*). Otherwise **Choose** your
     virtualenv or conda folder; its `bin/python` runs the job. **Clear** keeps it empty for that
     folder; a script job without one uses the node's `python3`. In **Commands** and
     **GPU session**, the *Python environment* card shows what your lines use; *Use <name>* adds the
     project's as an `export PATH="<env>/bin:$PATH"` line and *Remove* takes it out.
   - New job opens **empty** every time, unless you load a preset.
   - **Commands**: type the commands you would type in a terminal on the GPU node, for example
     `export PATH=/opt/cuda-12.8.0/bin:$PATH`, `make && ./run.sh 2>&1 | tee run.log`. They go into the
     batch script exactly as written and start in the working directory; the job stops at the first
     failing command. **Choose a file** sets the working directory to that file's folder and suggests
     a command for it (`python x.py`, `nvcc … x.cu` and run it, `bash x.sh`). Don't use
     `cd "$(dirname "$0")"`: in a batch job `$0` is SLURM's copy of the script, not your folder.
2. Under **GPU and resources**, click a partition tile and a GPU type tile (each shows how many are
   free at the last snapshot, not a reservation), set GPUs with − / +, click a time (10 min … 2 days,
   only those the partition allows) or type hours and minutes, and set CPUs and RAM. Turn on
   **E-mail me when the job ends or fails** for SLURM's own e-mail.
3. **Presets** (top of the form): **New preset** saves the GPU, resources, name, e-mail, folder and
   file under a name; choose one to load it, then **Save changes**, **Rename** or **Delete**.
4. **Review script** shows the exact batch script and checksum. Acknowledge any notices, click
   **Submit job**, then confirm. The job is submitted once.
5. Outcomes: **Accepted** (you get a job ID; it may wait in the queue), **Not submitted** (the reason
   and a suggested edit), or **Submission uncertain** (the connection dropped mid-way). For uncertain,
   use *Check my jobs for this submission* before submitting again; the app never retries by itself.

The app remembers what SLURM said about each partition you submitted to from this Mac: a partition
that accepted your last job shows *✓ accepted your last job* and needs no eligibility acknowledgement;
one that rejected your account shows *rejected you before* and warns before review. In My Jobs, **✕**
hides a finished submission from the list (it is still remembered for this purpose).

Use **Teaching** for normal training. **Interactive** is for short debugging: batch jobs there use
`sbatch` like any other, and the Notebooks tab can start an interactive kernel there (see
[Notebooks](#notebooks)). The app never opens an interactive GPU shell.

### Allocated vs utilised
A job that is *Pending* holds no GPU. When *Running*, SLURM has allocated the GPU to you, whether or
not your code is using it. The app shows scheduler allocation, not GPU utilisation or free memory.

### GPU sessions

For edit → build → test loops (a course's `make test1 && ./run.sh`), choose **GPU session**: put
lines that should apply to everything under *Setup lines* (`conda activate mls-asr`,
`export PATH=/opt/cuda-12.8.0/bin:$PATH`) and choose after how many idle minutes it ends. Once it is
**Running**, open it in My Jobs, type a block under **Commands to send** and press **Send**; turn on
**Follow** in the log to watch it. Each block runs in the folder, after the one before, and stops at
its first failing command; the log shows `@@icfcc-block <id> end rc=<exit code>`. Edit your files
(Projects, VS Code) between blocks. The GPU is released when the session has been idle that long,
reaches its time limit, or you press **Cancel job**. It is not a terminal: programs that wait for
input will not get any.

For buttons instead of typed blocks, use the project's **GPU Workbench** (Projects → project → GPU
Workbench): the same kind of session, with saved tasks and clickable compiler errors.

### Avoiding a broken node

If jobs fail at once with no log (My Jobs says SLURM stopped the job before it could run), the node
is usually at fault: a broken node frees up again instantly, so it keeps attracting jobs. Press
**Avoid <node> in new jobs** on that job, or type the node under **GPU and resources → Avoid nodes**.
New jobs of every type then carry `#SBATCH --exclude=<node>` (shown in the review) until you remove
it with ×. Tell Informatics support about the node too.

## My Jobs

My Jobs has two tabs. **All jobs** shows every job of yours on ICF, however it was submitted (this
app, `sbatch` in a terminal, a kernel). **Training runs** shows only the [training
workflows](#training-runs) submitted from this app, with what SLURM does not know. A job that is a
training run has a *Training run ›* link next to its name.

All jobs lists your queued/running jobs (`squeue`, every 45 s while visible) and the last 7 days of finished
jobs (`sacct`, when the site provides it). Open a job for scheduler details, failure hints
(timeout, out of memory, exit code) and logs:
- **Load log** fetches the last 64 KB; **Load new output** fetches only what was added since.
  *Follow* reloads every 10 s for running jobs while the window is visible.
- **Cancel job** appears only for your own pending/running jobs and asks for confirmation. The state
  changes to *Cancelled* once SLURM reports it.
- **Edit and run again** (jobs submitted from this app since 0.5.1, and finished training runs) opens
  New job filled in exactly as that job was reviewed. Change what you need (often just the last
  command), then review and submit as usual.

## Projects and VS Code

**Projects** (sidebar) lists folders you opened before and lets you browse your ICF home one folder
at a time (Back/Forward/Up, a path box, *Show hidden*, *New folder*). Each file, folder and link has
**Rename** (in place, never over an existing name) and **Delete** (after a confirmation; ICF has no
trash). Archives also have **Unpack**: it unpacks next to the archive on ICF and opens the result. A
folder packed by Transfers comes back under its own name; other archives get a folder named after the
archive. The archive is kept and nothing existing is overwritten. Unpacking runs on the login node, so
for big datasets of many small files prefer letting a training workflow unpack on scratch. Very large
folders show the first 1000 entries. Folders reached through a symlink must still be inside your home. Choose **Open as
project** on a folder to see its detail page.

- **Open in VS Code** starts the VS Code installed on your Mac with
  `code --remote ssh-remote+icf <project folder>`. VS Code makes **its own** SSH connection using your
  `~/.ssh/config` and may ask you to sign in again — the app never gives it your password. The app can
  only say that VS Code was asked to open the folder, not whether it connected.
- The **VS Code** card says whether VS Code and the **Remote - SSH** extension are installed and whether
  your `~/.ssh/config` lets VS Code reach `icf` (it needs a `ProxyJump` through the gateway when you
  are outside Informatics). If not, it shows a block to paste into `~/.ssh/config` yourself and a
  *Copy block* button. The app never edits that file.
- **Editing is not GPU compute.** VS Code's Run/Debug buttons run on the login node (hastings), which
  has no GPU for you and must not run training. Use **New training workflow** for GPU work.

### Sign VS Code in through this app (no password prompts)

Tick **Sign VS Code in through this app** on the VS Code card. VS Code then reuses the app's
signed-in connection, so neither the gateway nor ICF asks for your password. Your password never
leaves the app.

The first time, the app shows the two local changes it will make:
- a small ssh config file that only VS Code uses;
- one line in VS Code's `settings.json` (`remote.SSH.configFile`), with a backup of the old file.

Nothing changes on ICF or in `~/.ssh/config`.

While the app is connected and VS Code was opened from it, the toolbar shows **Shared with VS Code**
and the app does not disconnect for inactivity. If you disconnect or quit the app, VS Code
disconnects too; Disconnect asks first. Without the app, VS Code falls back to asking for passwords
as before. Untick the box to undo both changes.

### Editing files in the app

On a project page, click a text file in **Project files**, or use its **Edit** button, to edit it
without VS Code:
- **Supported files:** Python, C/C++, CUDA (`.cu`, `.cuh`) and Markdown get colours; other text files
  (`.txt`, `.sh`, `.json`, `.yaml`, …) open as plain text.
- **Keys:** Tab indents (press Esc, then Tab, to leave the editor). ⌘F searches and ⌘S saves.
- **Notebooks** (`.ipynb`) open in the [Notebooks](#notebooks) tab instead.

**Run on GPU (experimental).** Python (`.py`), CUDA (`.cu`), C++ (`.cpp`, `.cc`, `.cxx`) and C (`.c`)
files have a run bar above the editor. **Start kernel** reviews an interactive kernel exactly as in
the [Notebooks](#notebooks) tab; then type the program's arguments and press **Run on GPU** (⌘⇧Enter).
The text in the editor runs, saved or not, in the file's folder on the GPU node: Python as a script
(`__name__ == "__main__"`, `sys.argv` set), CUDA/C++/C compiled first (see
[compiled cells](#cuda-c-and-c-cells) for the compiler options). Output appears below the editor; a
compile error or a non-zero exit code is shown in red. The kernel keeps running between runs and stops
when you leave the file (the app asks first), like a notebook's.

**Saving.** Save writes to ICF only if nobody changed the file since you opened it, for example in
VS Code. If someone did, you choose **Reload from ICF** or **Overwrite the version on ICF**. Leaving
with unsaved edits asks first.

**Limits.** Files over 2 MB (20 MB for notebooks), binary files and symbolic links are not opened.

### GPU Workbench

Open a project and choose the **GPU Workbench** tab. It turns the build → test → fix loop into
buttons, on one GPU you keep while you work. Nothing needs configuring first.

1. **Start GPU session.** New job opens with a GPU session for this folder (your project's Python
   environment and CUDA toolchain as setup lines, if chosen). Check the GPU type and resources, review
   the script, submit. It queues like any job; the Workbench shows *Waiting for a GPU*, then *GPU
   allocated* with its node.
2. **Add a task**: a name and the command you would type, e.g. *Build* = `make`, *Test* = `make test`,
   *Run* = `python main.py`. If the project has a Makefile (or pytest configuration), *Suggested from
   this project* lists its targets; **Add…** lets you check one before saving it. Nothing is run to
   find them.
3. **Run.** The task is handed to the session once and runs on its GPU node in the project folder.
   It shows *Queued*, *Running*, then *Succeeded* or *Failed* with the exit code; the output updates
   every few seconds while the window is visible. Run another task, or the same one again once it has
   finished; there is no new SLURM job per run.
4. **Fix errors.** Compiler errors and warnings (nvcc, GCC, Clang) are listed with file and line;
   **Open at line** opens the file in the editor there. The raw output is always below.
5. **Edit and repeat.** In the editor, the **Project tasks** bar has **Build** / **Test**; with unsaved
   edits they become **Save & Build** / **Save & Test** (saved first, with the usual conflict check;
   nothing runs if the save fails). Prefer VS Code? Edit and save there, then press Run here.
6. **Benchmark and compare.** Run your benchmark task on the same session (same GPU), add a note, and
   tick two runs under *Recent runs* to compare them side by side. Use the same GPU type for timing
   comparisons; the time shown is the whole command, not the kernel.
7. **Stop session** when you are done (or let it end after its idle minutes).

**Example: a generic CUDA project.**

```
my-cuda-project/
├── Makefile        # all: app · test: app → ./app --test · bench: app → ./app --bench
├── src/kernel.cu
├── src/main.cpp
└── tests/
```

Open `my-cuda-project`, choose a CUDA toolchain under *Files & environment*, start a session, add
the suggested *Build* (`make`), `make test` and `make bench`. A typo in `src/kernel.cu` shows as
*Failed (exit code 2) — 1 compiler error* with **Open at line 42**; fix it, **Save & Build**, then
**Test**. A Python GPU project works the same with a task like `python train.py --epochs 1`; a
project with no build system just needs one task.

**Example (illustration only): MLS 2026 Homework 1.** `hw1-asr` has `make`, `make test1` …
`make test4`, `make test` in its Makefile; add them from the suggestions and add tasks
`./run.sh --cuda task1` and `./run.sh --profile`. Choose the `mls-asr` environment and the CUDA
toolchain first. Nothing in the app is specific to this course.

**What is stored.** Tasks and the last 30 runs (task, job, node, GPU type, command, status, exit
code, times, your note) are kept on this Mac in `projects.json`, for this account and project only.
Output stays on ICF in the session's folder (`icfcc-run/session-<job id>/done/`).

**Disconnecting** leaves the session running on ICF until it is idle or reaches its time limit; the
Workbench finds it again when you reconnect. A task that was running when the session ended shows
*Interrupted*; nothing is ever resubmitted for you.

### Job logs

Jobs write `slurm-<job id>.out` and `.err` into an `icfcc-run` folder in the folder they run in.
On a project's page, **Job logs → Check** counts them (nothing is read until you press it).
**Delete N old logs** removes only those last changed more than the chosen number of days ago, after
you confirm; other files, links and newer logs (including running jobs') stay.

### Python environment

On a project's page the **VS Code** and **Python environment** cards start folded to one line that
shows their status (VS Code and Remote - SSH found; the selected Python and CUDA toolchain). Click
the title to open or close a card; the app remembers your choice.

**Discover interpreters** checks `.venv`, `venv`, `env` in the project, interpreters you used before,
the system `python3` and a path you type (e.g. `~/projects/icf-env/bin/python`). Each one runs a tiny
`python -I -c` on the login node that reports its version and installed package versions (PyTorch,
NumPy, nbconvert) without importing them. Click **Use** to select one for the project.

Pick a **CUDA toolchain** (the university CUDA 12.8 toolchain is preconfigured; edit profiles in
Settings). The card shows whether the toolchain file exists on ICF and whether your PyTorch was built
for the same CUDA version. Only a job on a GPU node can confirm the GPU works — a `False` from
`torch.cuda.is_available()` on the login node means nothing. **Run the GPU smoke test** submits a
10-minute job that prints the PyTorch/CUDA versions and GPU model and multiplies two small matrices.

**Set as VS Code interpreter** previews a change to `.vscode/settings.json`
(`python.defaultInterpreterPath`), keeps all other settings, backs up the old file, and refuses to
write if the file changed meanwhile or contains comments (you get a snippet to paste instead).
Choosing an interpreter never allocates a GPU.

## Transfers

**Transfers** copies files between your Mac and your ICF home with SFTP over the connection you
already have (no second login), one file at a time.

- **Choose a file** opens a macOS file dialog. Pick the destination folder on ICF and a name (letters,
  digits, `. _ - + @ = ,`). The file is written as a hidden partial file, checked with SHA-256 against
  your Mac's copy and only then given its name. **An existing file is never overwritten.**
- **Choose a folder to pack** turns a folder into one `.tar.gz` first (thousands of small files are
  slow on NFS). Folders with links pointing outside them or special files are refused. The packed
  archive is deleted from your Mac after a verified upload. Use **Unpack** on it in Projects to get
  the folder back on ICF.
- **Download from ICF**: choose a file, then where to save it; the download is verified the same way.
- **Cancel** keeps the partial file; **Retry / resume** continues where it stopped (and starts over if
  the checksum does not match); **Discard partial file** deletes it. Transfers interrupted by quitting
  the app show as *Interrupted* and resume only when you click Retry.
- Settings → Transfers can cap the bandwidth. Your `/home` quota may be smaller than the free space
  shown by the disk.

## Training workflows

**New job → Python script with *Managed training*** or **Notebook**, **Run the GPU smoke test** in
Projects → Python environment (or *New training workflow…* on a project) builds one batch job that:

1. starts only on the GPU node SLURM allocates (never on the login node),
2. sets up your environment (toolchain, virtualenv) and checks Python,
3. creates a private scratch folder on the node's local disk (`/disk/scratch/<you>/icfcc-<job>-<tag>`),
   checks free space, copies each dataset archive from `/home` and unpacks it there after checking it
   is safe (no `..` or absolute paths, no links leaving the folder, no devices, no archive bombs),
4. runs your script (or notebook, or the GPU smoke test) with `$ICFCC_DATA_DIR`, `$ICFCC_OUTPUT_DIR`,
   `$ICFCC_CHECKPOINT_DIR`, `$ICFCC_RUN_DIR`, `$ICFCC_METRICS_FILE` and `$ICFCC_RESUME_FROM` set,
5. copies outputs back to `<script's folder>/runs/<job name>-<job id>/outputs`, verified with SHA-256,
6. deletes its scratch folder.

Fields: project, script and arguments (one per line; `{data}`, `{outputs}`, `{checkpoints}`,
`{scratch}`, `{run_dir}`, `{resume}` are replaced by those folders), interpreter, toolchain, dataset
archives (choose on ICF or **Upload an archive from this Mac**), scratch location, space to reserve,
Hugging Face cache (on scratch, a persistent `/home` folder that is never deleted, or a packed cache
staged to scratch), checkpoint policy (*Synced*, *Straight to /home*, *At the end*), resume
checkpoint, environment variables and GPU resources. Results always go next to your code, in
`runs/` inside the script's folder. Presets store the configuration on this Mac; they are checked
again every time.

**Review workflow** shows the exact script, where the run folder, logs and scratch will be, and what
is checked on ICF right before `sbatch`. Acknowledge any notices, click **Submit workflow**, confirm.
It is submitted exactly once, like a V2 job.

### Checkpoints and what survives

Write checkpoints to `$ICFCC_CHECKPOINT_DIR`:

| Policy | Where | Survives a node failure? |
|---|---|---|
| Scratch, copied to /home periodically (default every 30 min) | scratch, synced to `<run>/checkpoints` | the last synced copy |
| Directly in /home | `<run>/checkpoints` on NFS | yes, but more NFS load |
| Scratch only | scratch, copied at the end | no |

Results and checkpoints are copied back when the job ends, fails, is cancelled, or gets close to its
time limit (your program gets SIGTERM *copy-back warning* seconds before the limit — save and exit on
SIGTERM; such a run shows *Timed out* with what was copied). **Nothing can be copied from a node that fails or loses power**; only what was synced before
survives. `/home` is NFS and is **not backed up** — copy important results elsewhere (e.g. Git, your
Mac, or AFS if you have it).

Example files for trying all of this cheaply are in [`docs/examples/workflow-smoke/`](examples/workflow-smoke/) (a tiny dataset
builder, a tiny PyTorch training script and a notebook, with a test table).

### Training runs

**My Jobs → Training runs** lists workflows submitted from this Mac, also after you restart the app (the jobs
keep running while the app is closed; nothing is resubmitted). Each run shows two states: the
**workflow state** (Queued, Node allocated, Staging data, Training, Saving checkpoints, Copying
results, Completed, Failed, Cancelled, Timed out, Node failure, Needs your check) and the
**scheduler state** from SLURM. They can differ: a job SLURM calls finished is *Failed* here if
copying results back failed.

A run's page shows the node and GPU, runtime and time left, checkpoint and result status, failure
type (e.g. GPU out of memory, CUDA mismatch, scratch full, unsafe archive, result copy-back failed) and
*What can be recovered*. You can read logs, load **metrics** (if your script writes JSON lines such as
`{"step": 100, "loss": 0.42}` to `$ICFCC_METRICS_FILE`), browse and download outputs and checkpoints,
**Resume from this** a checkpoint (prefills a new workflow), open the run folder in VS Code, or cancel
it from My Jobs. *Needs your check* means the submission outcome is unknown: use *Check my jobs for
this submission* before submitting again.

The Training runs tab checks SLURM and the runs' status files at most once a minute, only while it is
visible and a run is still active.

### Batch notebooks

A notebook can also run as a **batch job** (workflow type *Notebook*): executed top to bottom on the
GPU node with `nbconvert` (install it in your environment), and the executed notebook is saved with the
results. Use this for long or unattended runs; use the [Notebooks](#notebooks) tab to work cell by cell.

## Notebooks

The **Notebooks** tab opens `.ipynb` files from your projects (click one in Project files, or use
**Open a notebook on ICF**; **New file** there creates an empty notebook). Recent notebooks are listed
for one-click reopening.

**The page.** Notebooks look as they do in JupyterLab: Markdown cells are rendered (headings, lists,
tables, code, images attached to the cell) until you double-click them; code cells show `[n]:` prompts
and their outputs: text, coloured errors, progress bars, tables (e.g. pandas), images and plots. Each
selected cell has a small toolbar (type, move, clear output, delete), and hovering between cells shows
**+ Code** / **+ Markdown**. Links are shown, not opened.

**Interactive kernel (experimental).** Click **Start kernel**, check the resources (an Interactive
partition, GPU type and count, CPUs, memory, time limit up to the partition's maximum) and the Python
environment (taken from the notebook's project; it needs `ipykernel`: `pip install ipykernel`), then
**Review**. The sheet shows the exact `srun` line and the notices to confirm; **Start kernel** asks SLURM
for the GPU. The chip shows *Queued · job N* until it starts, then the Python version, the node and the
time left. Variables stay in memory between cells. Outputs appear as they arrive, and **Save** writes
them into the notebook, as Jupyter does.

The kernel holds the GPU until you **Stop** it, close the notebook or disconnect (the app asks first; switching to another tab keeps it),
after 30 minutes without running a cell, or at its time limit. **Interrupt** stops the running cell;
**Restart** clears all variables. *Run all* stops at the first error.

### CUDA, C and C++ cells

Choose **CUDA**, **C++** or **C** in a cell's type menu, or start a code cell with `%%cuda`, `%%cpp` or
`%%c` (the notebook stays an ordinary Jupyter notebook). Running the cell compiles it on the GPU node
and runs the program there; its output streams into the cell:

```
%%cuda -O3 -lcublas -- 1048576
#include <cstdio>
int main(int argc, char **argv) { … }
```

- **First line:** compiler flags, then `--` and the program's arguments.
- **Compilers:** `nvcc -O2 -arch=native` (the GPU of your allocation; pass `-arch=sm_75` or
  `-gencode …` to choose, e.g. for CUDA older than 11.6), `g++ -std=c++17 -O2`, `gcc -O2`. Headers in
  the notebook's folder are found (`-I`), and the program runs in that folder.
- **`nvcc` comes from the project's CUDA toolchain** (Projects → Python environment); choose one before
  starting the kernel. The kernel chip's tooltip lists the compilers it found.
- **Errors:** compiler messages appear in the cell, and a failed build or a non-zero exit code marks the
  cell as an error, so *Run all* stops there. **Interrupt** stops a running program.
- Each run is a new process: C/C++ variables do not persist between cells, unlike Python's.

**Full screen.** The ⤢ button (or ⌃⌘F) hides the sidebar and status bar and makes the window full
screen, like an editor's zen mode.

| Keys (outside a cell's editor) | |
|---|---|
| ⇧ Enter / ⌘ Enter / ⌥ Enter | Run, then select next / stay / insert a cell below |
| Enter, Esc | Edit the selected cell / leave its editor |
| A / B | Insert a cell above / below |
| M / Y | Make the cell Markdown / code |
| D D | Delete the cell |
| ↑ ↓ (K J) | Select the previous / next cell |
| I I / 0 0 | Interrupt / restart the kernel |

The keyboard button in the toolbar lists them too.

## Terminal

**Terminal** (sidebar) opens a shell on the ICF head node, using the connection the app already has:
no second window and no second login. Use it for setting up environments (`conda create`,
`pip install`), moving files, `squeue` and other short commands. Prompts, Ctrl-C, colours and
resizing work. It keeps running while you visit other screens, and ends when you type `exit`, press
**Disconnect**, or quit; **New session** starts another.

It is your own account's shell, so it can do anything your account can, including deleting files.
Heavy work (training, long installs of big packages) belongs in a job, not on the head node.

**Command library** (right side). Pick a category or search, then **Insert**: the command appears at
the prompt without running. Change anything in `<brackets>` (an environment name, a folder), then press
Enter. **Copy** copies it instead. Commands that delete are marked **Deletes**. Under **Save your own**
you can keep a command of yours (it stays on this Mac, in **Mine**).

- *GPU & drivers* only inspects (`nvidia-smi`, `nvcc --version`): NVIDIA drivers are managed by the
  ICF admins and cannot be updated from your account. Ask them if you need a newer one.
- The head node has no GPU, so `torch.cuda.is_available()` is `False` there; check it in a GPU job.
- The terminal needs WebGL (every supported macOS has it).

## Refresh and load on ICF

The app refreshes once a minute (configurable 45 s – 10 min in Settings) only while its window is
visible and connected. **Refresh** works at most every 10 s. Each refresh is one SSH command with two
read-only `scontrol` queries. Minimised or hidden = no queries. After 30 minutes without activity the
connection closes.

## Disconnect and forget

**Disconnect** closes the app's SSH connection. It does not affect jobs or other SSH/VS Code sessions.
**Forget saved password** (login screen) deletes this profile's Keychain items after confirmation.

## Troubleshooting

| Message | What to do |
|---|---|
| Host key has CHANGED | Do not continue. Ask Informatics support to confirm the new key, then edit `~/.ssh/known_hosts` yourself. |
| Signed in, but ICF took more than 60 s to run its first command | ICF was slow to start your login. Connect again; the second try is usually fast. |
| Authentication failed | Check UUN/password; if you use a saved password, Forget it and type it again. |
| Host name could not be resolved / Network error | Check network/VPN and that `ssh icf` works in Terminal. |
| Can't reach student.ssh.inf.ed.ac.uk | Off campus: connect the VPN (the app offers Tunnelblick). Nothing was sent. |
| The SLURM controller did not answer | Cluster-side issue; last good data stays visible; retries back off automatically. |
| VS Code opens but cannot connect | Check the VS Code card in Projects: Remote - SSH installed, and `~/.ssh/config` has `Host icf` with `ProxyJump` through the gateway. VS Code asks for its own password. |
| "This folder's path contains spaces or special characters" | Rename the folder on ICF (letters, digits, `. _ - + @ = ,`); jobs need such paths. |
| Upload refused: already exists | Choose another name; the app never overwrites. |
| Workflow failed: Scratch / disk full | The node's local disk lacked space for data + reserve; reduce sizes or retry later. |
| Workflow failed: Unsafe archive | The archive has paths or links that would leave its folder; repack it with the app's folder packer. |
| Workflow failed: Result copy-back failed | Training finished but the copy to `/home` failed (quota?). A partial copy is in `.outputs.partial`. |
| Needs your check | The connection dropped during submission. Check my jobs before submitting again. |
