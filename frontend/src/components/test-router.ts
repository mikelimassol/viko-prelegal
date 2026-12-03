import { vi } from "vitest";

/** Shared `next/navigation` router mock for component tests. */
export const router = { replace: vi.fn() };
