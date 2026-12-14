// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { SAVE_DELAY, flushPendingSaves, useAutosave } from "./autosave";
import { saveDocument, type DocumentChanges, type SavedDocument } from "./saved";

vi.mock("./saved", () => ({ saveDocument: vi.fn() }));
const save = vi.mocked(saveDocument);

/** Each save waits until the test settles it, in the order they were made. */
let settle: ((ok: boolean) => void)[];

beforeEach(() => {
  vi.useFakeTimers();
  settle = [];
  save.mockReset().mockImplementation(
    () =>
      new Promise<SavedDocument>((resolve, reject) =>
        settle.push((ok) => (ok ? resolve({} as SavedDocument) : reject(new Error("offline")))),
      ),
  );
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const changes = (purpose: string): DocumentChanges => ({ documentType: "mutual-nda", answers: { purpose }, messages: [] });
const STORED = changes("stored");

function editor(stored: DocumentChanges | null = STORED) {
  return renderHook(({ value }) => useAutosave(7, value, stored), { initialProps: { value: changes("stored") } });
}

async function finish(index: number, ok = true) {
  await act(async () => settle[index](ok));
}

test("does not save a draft that was only opened", () => {
  const { result } = editor();
  act(() => vi.advanceTimersByTime(SAVE_DELAY * 2));
  expect(save).not.toHaveBeenCalled();
  expect(result.current).toBe("saved");
});

test("saves shortly after the changes stop", async () => {
  const { result, rerender } = editor();
  rerender({ value: changes("a") });
  rerender({ value: changes("ab") });
  expect(result.current).toBe("saving");
  act(() => vi.advanceTimersByTime(SAVE_DELAY));
  expect(save).toHaveBeenCalledExactlyOnceWith(7, changes("ab"), false);
  await finish(0);
  expect(result.current).toBe("saved");
});

test("a change made during a save is sent after it, so the newest always wins", async () => {
  const { rerender, unmount } = editor();
  rerender({ value: changes("first") });
  act(() => vi.advanceTimersByTime(SAVE_DELAY));
  rerender({ value: changes("second") });
  // Closing the editor while the first save is on its way.
  unmount();
  expect(save).toHaveBeenCalledTimes(1);
  await finish(0);
  expect(save).toHaveBeenCalledTimes(2);
  expect(save).toHaveBeenLastCalledWith(7, changes("second"), true);
});

test("closing the editor sends unsaved changes at once, with keepalive unless they are large", () => {
  const { rerender, unmount } = editor();
  rerender({ value: changes("unsaved") });
  unmount();
  expect(save).toHaveBeenCalledExactlyOnceWith(7, changes("unsaved"), true);

  save.mockClear();
  const large = editor();
  large.rerender({ value: changes("x".repeat(70_000)) });
  large.unmount();
  expect(save).toHaveBeenCalledExactlyOnceWith(7, changes("x".repeat(70_000)), false);
});

test("flushing sends pending changes without waiting for the delay", async () => {
  const { rerender } = editor();
  rerender({ value: changes("pending") });
  const flushed = flushPendingSaves();
  expect(save).toHaveBeenCalledExactlyOnceWith(7, changes("pending"), false);
  await finish(0);
  await flushed;
});

test("reports a failed save and tries again on the next change", async () => {
  const { result, rerender } = editor();
  rerender({ value: changes("a") });
  act(() => vi.advanceTimersByTime(SAVE_DELAY));
  await finish(0, false);
  expect(result.current).toBe("failed");

  rerender({ value: changes("ab") });
  act(() => vi.advanceTimersByTime(SAVE_DELAY));
  expect(save).toHaveBeenLastCalledWith(7, changes("ab"), false);
  await finish(1);
  expect(result.current).toBe("saved");
});
