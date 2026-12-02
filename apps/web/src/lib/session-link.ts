/**
 * The console's address of the session an agent worked in, from what a version or a proposal records: who it was for,
 * the computer by the name its plugin gave, and the session's id. Only the reader's own work links, since the session
 * lives on one of their computers. The recorded name is the computer's name on the relay until somebody renames it, so
 * a computer found by that name is the one; a renamed computer gives no link.
 */

import { useEffect, useState } from 'react';

import { myComputers, type MyComputer } from './relay';

export interface SessionMark {
  author: { id: string };
  computer: string;
  sessionId: string;
}

export function sessionAddress(teamId: string, me: string, mark: SessionMark | undefined, computers: readonly Pick<MyComputer, 'id' | 'name'>[]) {
  if (!mark || mark.author.id !== me || !mark.sessionId || !mark.computer) return null;
  const host = computers.find((c) => c.name === mark.computer);
  return host ? `/teams/${teamId}/my-dsh/${host.id}/${encodeURIComponent(mark.sessionId)}` : null;
}

/** `sessionAddress`, reading the reader's computers once the mark could name one of them. */
export function useSessionLink(teamId: string, me: string, mark: SessionMark | undefined) {
  const [computers, setComputers] = useState<MyComputer[] | null>(null);
  const own = !!mark && mark.author.id === me && !!mark.sessionId && !!mark.computer;
  useEffect(() => {
    if (!own || computers) return;
    let live = true;
    myComputers(me).then((list) => live && setComputers(list), () => live && setComputers([]));
    return () => {
      live = false;
    };
  }, [own, computers, me]);
  return computers ? sessionAddress(teamId, me, mark, computers) : null;
}
