# Show Pilot — working rules

## Task title in the chat

Jay runs many Show Pilot chats at once. So the chat always shows what it is working on:

- **Starting a new task** (a new feature, fix or change, not a follow-up on the same one): the first line of your reply is a title, as its own line, before anything else:
  `## 🎯 Job <number> · <what it is, in a few words>`
  e.g. `## 🎯 Job 529 · Only showpilot.space when shared or searched`. Use the job's number from the work board (claim or add the job first). No job yet (a question, a lookup): `## 🎯 <what it is>`.
- **Coming back to a task** after working on another one in the same chat: the same title line again, so the switch is clear.
- **Finishing a task:** end the report with `✅ Job <number> · <title>: <shipped / waiting for push / done>`.
- Follow-up messages on the same task don't repeat the title.
- **Title in the Progress box (the one that stays on screen):** the chat's Progress box (top right, the task list) is Jay's title box for what this chat is working on now. At the start of every new task, edit or fix, create ONE task-list item titled `🎯 Job <number> · <what it is>` (sentence case, no all-caps, a few words; no job: `🎯 <what it is>`), set it `in_progress`, and keep it at the top: don't bury it under lots of step items (use few or no other items). When the task ships or is done, mark it `completed` and delete any leftover step items, so only the newest title shows. When you switch back to an earlier task, create its title item again. In an older chat whose Progress box is full of old steps, delete those old items first so the title is what shows.
- **Focus page (the box per chat):** Jay keeps `/focus` open in a browser tab beside his Claude chat list. One box per chat from the `chat_focus` table (Supabase project `tbskirwlveqbjqyvtpiz`); he drags boxes and resizes them from the corners. At the start of every new task, when you switch tasks, and when the status changes (Working, Waiting for push, Shipped), update your chat's row with the Supabase tool (`execute_sql`): `insert into public.chat_focus (chat_key, chat_name, job, title, status) values ('<the chat's exact name in Jay's sidebar>', '<the same exact name>', null, '<what it is working on, a few words, sentence case>', '<Working | Waiting for push | Shipped>') on conflict (chat_key) do update set chat_name = excluded.chat_name, title = excluded.title, status = excluded.status, hidden = false, updated_at = now();`. Use the chat's exact sidebar name (emoji and spacing included, e.g. `++✅ M A I N ✅++`) as the key; if you don't know it, ask Jay once. A database trigger matches names ignoring case, spaces and symbols, so a slightly different spelling updates the existing row instead of adding a duplicate. A brand-new chat appears at the bottom of the list. If you have no Supabase tool in this chat, skip it and say so.
- **Work Board is the pinned view:** Jay keeps the Work Board pinned in his sidebar, and its "Now working on" strip shows every job that's `in_progress` or `waiting_push`, big, at the top. So claim the job before you start, keep its title short and clear, and move its status the moment it changes (`waiting_push` when committed, `done` after the push). That's what Jay looks at to see what each chat is doing.
- **Chat name:** on a chat's first task, suggest Jay rename the chat to `Job <number> · <title>`, since the chat's name is the one label that always stays at the top.

## Push / deploy requires explicit approval

Never ship Show Pilot code without Jay's go-ahead. "Shipping" means any of:

- `git push` (to any branch on any remote)
- a Vercel deploy (`vercel`, `vercel --prod`, or triggering one via push)
- `supabase db push`, applying a migration to the hosted project, or deploying an edge function
- anything else that changes what's live for real users

### The flow

1. Do the work. Stage and commit locally if that's appropriate — committing is fine, pushing is not.
2. Call the **PushNotification** tool with a one-line summary of what's ready. Lead with the substance, not "task done." Examples:
   - `Show Pilot: fixed shared-event-not-saving-to-linked-tab. 2 files changed, ready to push?`
   - `Show Pilot: order-number intake form built + migration written. Push + migrate?`
3. **Stop and wait.** Do not push. Say in the chat exactly what will be pushed (files changed, commit message, and whether a Vercel deploy or Supabase migration rides along).
4. Push only on an explicit yes — "push it", "ship it", "go ahead". Silence, a thumbs-up on something else, or "looks good" on a diff is not approval to push.
5. If there's no answer, leave the commits local and end the turn saying the work is committed and waiting.

### Notes

- Read-only work (answering questions, reviewing files, explaining code) needs no notification. Don't ping the phone for it.
- One notification per batch of work, not per file.
- If a push is rejected or needs a rebase, report it — don't force-push.

## Parallel chats

Jay runs several Claude chats on Show Pilot at once, each on its own task, and more than one may push to `main`. Assume someone else changed the code since you last looked.

1. **Start fresh.** Before editing, get the latest `main` from GitHub (`git fetch` + rebase or pull, or a fresh clone). Don't build on an old copy or on files from Jay's local folder without checking they match `main`.
2. **Stay in your lane.** Touch only the files your task needs. If you need a file another chat is likely working on (the same page or a shared component), say so to Jay before making big changes to it.
3. **Re-check right before pushing.** Once you have approval, `git fetch origin main` again. If `main` moved, rebase your commit onto it, read the incoming changes to any file you touched, and rebuild (`npx vite build`). If the build fails, or someone else changed the same lines, stop and tell Jay. Don't force-push and don't quietly drop anyone's work.
4. **Mention what moved.** If `main` changed under you, say so when you report the push, including whether your change had to be adapted to fit.
5. **Jay's local folder is not the source of truth.** It can be behind GitHub. After pushing from the cloud, remind Jay to `git pull` locally. Never overwrite a local file with an older or newer version of it without saying so.
6. **Vercel's daily limit.** The account can make 100 deployments a day, shared by every chat; past that, pushes don't go live for up to 24 hours ("Deployment rate limited" on the commit). Only `main` deploys (`git.deploymentEnabled` in `vercel.json`) and the marketing site (`site/`) only by hand. So batch related fixes into one push where you can, and check the commit's Vercel status after pushing (`gh api repos/killthisworld/ShowPilot/commits/<sha>/status`) before saying it's live.
7. **Big features can use a branch.** For large or risky work, offer a feature branch (`feature/<name>`) instead of pushing straight to `main`, and let Jay decide.

## Self-check before building

The goal: Show Pilot holds a huge amount of information and work, but every screen (phone, iPad, desktop) should feel specific to its user, never cluttered, and give a sense of accomplishment by condensing all that communication into a simple, organized, good-looking layout.

Before building anything (after the mockup, before code), run the design through the Show Pilot self-check and answer it honestly in the chat: efficient, already exists, unique to Show Pilot, fits the everyday workflow, simple, both ends, effort on the other side, condensed with a sense of accomplishment, before the day not on it (event day is for reading, not doing). Change the design where an answer is weak, and say what changed. The full list is in the Show Pilot project doc `claude/design-principle-self-check-before-building.md`.

## Work board

All Show Pilot work is tracked on the Show Pilot Work Board: https://claude.ai/artifact/MsEVVRv2X4zJjvDmEmxjwv. Jobs are in its database (collection `jobs`, docs `job-<number>`), read and written with the ArtifactData tool.

- **Started with `/showpilot-task <n>`:** follow that skill. It claims the job, works it, and hands it back.
- **Asked for code work directly, with no job number:** check the board first. If an `in_progress` job covers the same files or page, tell Jay before starting. Otherwise add a job for the work (next free number) and claim it, so other chats can see it.
- **One job per chat.** Keep the job's `status`, `files` and `summary` current: `in_progress` while working, `waiting_push` when committed and waiting for approval, `done` after the push.
- **Found something else broken along the way?** Add it to the board as a new `open` job instead of fixing it on the side.
- **Push rules still apply.** Moving a job to `waiting_push` does not count as approval. Only Jay's explicit "push it" does.
