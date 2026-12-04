import { useCallback, useEffect, useRef, useState } from "react";
import { saveDocument, type DocumentChanges } from "./saved";

export type SaveStatus = "saved" | "saving" | "failed";

/** How long the editor waits after the last change before saving. */
export const SAVE_DELAY = 800;

/** Browsers refuse keepalive requests whose bodies add up to more than 64 KB. */
const KEEPALIVE_LIMIT = 60_000;

/** Sends the open editors' unsaved changes now; sign-out waits for it. */
const flushers = new Set<() => Promise<void>>();

export function flushPendingSaves(): Promise<void> {
  return Promise.all([...flushers].map((flush) => flush())).then(() => {});
}

/**
 * Saves `changes` to draft `id` shortly after they stop changing.
 *
 * `stored` is what the server already holds for the draft, so opening one does not
 * save it again. Saves go out one after another, so the server always ends up with
 * the latest. After a failed save, the next change tries again. Unsaved changes are
 * sent when the page is hidden or the editor closes.
 */
export function useAutosave(id: number | null, changes: DocumentChanges, stored: DocumentChanges | null): SaveStatus {
  const body = JSON.stringify(changes);
  const baseline = stored && JSON.stringify(stored);
  // What the server holds, as last saved from here; a different draft starts from its baseline.
  const [saved, setSaved] = useState<{ id: number | null; body: string | null }>({ id, body: baseline });
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const current = saved.id === id ? saved.body : baseline;
  const dirty = id !== null && body !== current;

  // The latest values, for timers and page events, which outlive a render.
  const latest = useRef({ id, body, baseline });
  useEffect(() => {
    latest.current = { id, body, baseline };
  });
  // The last body handed to the server for a draft, and the saves still running.
  const sent = useRef<{ id: number | null; body: string | null }>({ id: null, body: null });
  const queue = useRef<Promise<void>>(Promise.resolve());
  const running = useRef(0);

  /** Queues a save of the latest changes, unless they are already saved or queued. */
  const save = useCallback((closing: boolean): Promise<void> => {
    const { id: draft, body: next, baseline: held } = latest.current;
    const last = sent.current.id === draft ? sent.current.body : held;
    if (draft === null || next === last) return queue.current;
    sent.current = { id: draft, body: next };

    const send = () =>
      saveDocument(draft, JSON.parse(next), closing && next.length < KEEPALIVE_LIMIT).then(
        () => {
          setSaved({ id: draft, body: next });
          setFailed(false);
        },
        () => {
          // Forget what was sent, so the next change saves everything again.
          sent.current = { id: draft, body: null };
          setFailed(true);
        },
      );
    // A save waits for the one on its way, so an older one never lands after a newer
    // one; with none on its way it goes out at once, which a closing page needs.
    const request = running.current === 0 ? send() : queue.current.then(send);
    running.current += 1;
    setSaving(true);
    queue.current = request.finally(() => {
      running.current -= 1;
      if (running.current === 0) setSaving(false);
    });
    return queue.current;
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const timer = setTimeout(() => void save(false), SAVE_DELAY);
    return () => clearTimeout(timer);
  }, [dirty, body, save]);

  useEffect(() => {
    if (id === null) return;
    const flush = () => save(false);
    const close = () => void save(true);
    const onVisibility = () => {
      if (document.visibilityState === "hidden") close();
    };
    flushers.add(flush);
    window.addEventListener("pagehide", close);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      flushers.delete(flush);
      window.removeEventListener("pagehide", close);
      document.removeEventListener("visibilitychange", onVisibility);
      close();
    };
  }, [id, save]);

  if (failed) return "failed";
  return saving || dirty ? "saving" : "saved";
}
