import type { MyComputer } from './relay';

/** A missing roster (older server) or null (not reported) does not hide a computer. An empty roster does. */
export function computerInTeam(computer: Pick<MyComputer, 'teams'>, teamId: string) {
  return computer.teams == null || computer.teams.includes(teamId);
}
