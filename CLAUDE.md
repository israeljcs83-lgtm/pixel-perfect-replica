# CLAUDE.md

See also [AGENTS.md](AGENTS.md) for Lovable-managed areas and architecture rules.

## Git sync rules

This repo is two-way synced with Lovable.

1. **Start of every session:** before making any changes, run `git pull` on the
   `main` branch. If there are conflicts, stop and explain them to the user
   before resolving anything.
2. **After finishing a requested set of changes:** run `git status`, show the
   user a short summary of what changed, then commit with a clear one-line
   message describing the change and `git push`.
3. **Never** force-push, never rewrite history, and never commit changes to the
   `.env` file or any file containing secret keys.
4. **If a push fails** because Lovable made newer changes, pull first, then
   push again.
