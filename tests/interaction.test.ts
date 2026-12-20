import { test, expect } from "bun:test";
import {
  owner,
  reduceInput,
  tracePacket,
  logical,
  drag,
} from "../src/core/interaction";
import expected from "../PostM5/examples/expected-replay.json";
import trace from "../PostM5/examples/viewer-trace.json";
import builtIn from "../examples/viewer-trace.json";
test("Studio reproduces the independent 18-row trace twice and expires a raise", () => {
  expect(builtIn).toEqual(trace);
  for (const session of ["first", "next"]) {
    let state = owner(session);
    trace.rows.forEach((row, index) => {
      state = reduceInput(state, tracePacket(session, row));
      expect(expected[index]).toEqual(logical(state));
      if (row.seq === 6) {
        expect(logical(state, 2249).flare).toBe(true);
        expect(logical(state, 2250).flare).toBe(false);
      }
    });
  }
});
test("input ownership, jitter, cooldown and rejected packets", () => {
  let i = owner("a");
  const sample = (
    seq: number,
    p: number,
    tMs = seq * 100,
    gesture?: string,
  ) => ({
    seq,
    tMs,
    session: "a",
    gesture,
    state: { x: 0, y: 1, present: true, count: 1, proximity: p },
  });
  for (const [n, p] of [0.64, 0.65, 0.64, 0.46, 0.45].entries()) {
    i = reduceInput(i, sample(n, p));
    expect(i.state).toBe(n === 0 || n === 4 ? "present" : "near");
  }
  for (const delta of [
    { seq: 4 },
    { tMs: 400 },
    { session: "b" },
    { seq: NaN },
    { state: { ...i.visitor, x: Infinity } },
    { state: { ...i.visitor, present: false } },
  ])
    expect(reduceInput(i, { ...sample(5, 1), ...delta })).toBe(i);
  i = reduceInput(i, sample(5, 1, 500, "swipeLeft"));
  expect(i.swaps).toBe(0);
  i = reduceInput(i, sample(6, 1, 501, "swipeRight"));
  expect(i.swaps).toBe(1);
  i = reduceInput(i, sample(7, 1, 1300, "swipeLeft"));
  expect(i.swaps).toBe(1);
  i = reduceInput(i, sample(8, 1, 1301, "swipeLeft"));
  expect(i.swaps).toBe(2);
  expect(reduceInput(owner("b"), sample(9, 1)).seq).toBe(-1);
  expect(drag(-0.25, 0.12, 600)).toBe("swipeLeft");
  expect(drag(0.4, 0.23, 300)).toBeUndefined();
  expect(drag(0.4, 0, 601)).toBeUndefined();
});
