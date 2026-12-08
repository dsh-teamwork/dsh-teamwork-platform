/**
 * The tools DSH registers under these names (DSH 0.2.2: `dsh-tool-fs`,
 * `-fs-search`, `-bash`, `-web`, `-todo`, `-ask-user`, `-skill`), and the
 * Teamwork plugin's `teamwork_artifact`, which every member has. A preset may name
 * others, such as a plugin's; the editor keeps those as they are. Each one's
 * description is `team.tools.<name>`.
 */
export const DSH_TOOLS = [
  'read',
  'write',
  'edit',
  'apply_patch',
  'glob',
  'grep',
  'bash',
  'web_search',
  'web_fetch',
  'todo_write',
  'ask_user_question',
  'skill',
  'teamwork_artifact',
  'teamwork_knowledge',
] as const;
