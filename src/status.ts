/** In-memory progress and last-result tracking, shown in the page as the busy banner and the green/red indicators. */
export interface LastRun {
  ok: boolean;
  message: string;
  at: string;
}

export const status = {
  busy: null as null | { action: string; label: string; since: string },
  last: {} as Record<string, LastRun>,
  /** Whether the saved login for a site was accepted on its last real use. Unset until used. */
  session: {} as Record<string, "ok" | "bad">,
};
