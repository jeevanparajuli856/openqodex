// Whether the push hook's line sends the developer back to an incomplete
// review (issue 485).
import { expect, it } from "vitest";
import { rerunMayHelp } from "../src/outcome.js";
import type { ReviewCoreResult, SeatRun } from "../src/review-change.js";

type Agent = Extract<ReviewCoreResult, { ended: "reviewed" }>;

function agent(over: { boundary?: true; note?: string; causes?: Agent["causes"] } = {}): Agent {
  const unread = [{ path: "a.ts", start: 1, end: 2, ...(over.note ? { note: over.note } : {}) }];
  return { ended: "reviewed", causes: over.causes ?? [], completion: { status: "incomplete", coverage: { unread }, ...(over.boundary ? { boundary: true } : {}) } } as unknown as Agent;
}

const seats = (...of: [SeatRun["status"], SeatRun["result"]][]) => ({ ended: "side-by-side", seats: of.map(([status, result]) => ({ status, result })) }) as unknown as ReviewCoreResult;

it("a timeout, a failed reviewer and an unread range may pass on a rerun", () => {
  expect(rerunMayHelp(agent())).toBe(true);
  expect(rerunMayHelp(agent({ causes: [{ cause: "deadline_timeout" }, { cause: "reviewer_failed", unit: "u1" }] }))).toBe(true);
});

it("a crossed boundary, a range too big for a brief and a refused budget will not", () => {
  expect(rerunMayHelp(agent({ boundary: true }))).toBe(false);
  expect(rerunMayHelp(agent({ note: "too big for a brief" }))).toBe(false);
  expect(rerunMayHelp(agent({ causes: [{ cause: "deadline_timeout" }, { cause: "budget_refused" }] }))).toBe(false);
});

it("side by side, one seat that may finish is enough, unless a seat crossed its boundary", () => {
  const unavailable = { ended: "unavailable" } as unknown as SeatRun["result"];
  expect(rerunMayHelp(seats(["timed_out", agent()], ["unavailable", unavailable]))).toBe(true);
  expect(rerunMayHelp(seats(["failed", agent({ causes: [{ cause: "budget_refused" }] })], ["unavailable", unavailable]))).toBe(false);
  expect(rerunMayHelp(seats(["incomplete", agent({ causes: [{ cause: "budget_refused" }] })], ["unavailable", { ...unavailable, started: true } as SeatRun["result"]]))).toBe(true);
  expect(rerunMayHelp(seats(["timed_out", agent()], ["boundary", agent({ boundary: true })]))).toBe(false);
});
