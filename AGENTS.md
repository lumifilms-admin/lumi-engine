# Instructions for AI agents

* Read the knowledge base first (`lumifilms-admin/lumi-production-system`: AGENTS.md, CONTEXT.md,
  DECISIONS.md). Decisions are recorded there, not here.
* The recorder must stay silent: no bot token, no outgoing requests. Keep `test/silent.test.js` passing
  and never weaken it.
* Never commit message data, chat exports, database exports or secrets.
* Run `npm test` before every commit. Push only with the owner's approval.
* Nothing goes live (deploy, webhook change, posting in a group) without the owner's go in the current session.
