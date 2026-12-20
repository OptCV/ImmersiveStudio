import { z } from "zod";
const unit = z.number().min(0).max(1);
const state = z
  .strictObject({
    present: z.boolean(),
    count: z.int().min(0).max(100),
    x: unit,
    y: unit,
    proximity: unit,
    confidence: unit.optional(),
  })
  .refine((s) => s.present === s.count > 0);
const gesture = z.enum(["swipeLeft", "swipeRight", "raise", "reset"]);
const packet = z.strictObject({
  session: z.string().min(1).max(80),
  seq: z.int().nonnegative(),
  tMs: z.number().nonnegative(),
  state,
  gesture: gesture.optional(),
});
export type Gesture = z.infer<typeof gesture>;
export type Visitor = z.infer<typeof state>;
export type Variant = "gold" | "blue";
type Mode = "idle" | "present" | "near" | "group";
const absent: Visitor = {
  present: false,
  x: 0.5,
  y: 0.5,
  count: 0,
  proximity: 0,
};
export function owner(session: string, initial: Variant = "gold") {
  return {
    session,
    initial,
    seq: -1,
    tMs: -1,
    state: "idle" as Mode,
    visitor: absent,
    variant: initial,
    swaps: 0,
    changed: false,
    lastSwipe: -Infinity,
    lastRaise: -Infinity,
    shimmer: false,
    events: [] as string[],
  };
}
export type Interaction = ReturnType<typeof owner>;
export function reduceInput(old: Interaction, input: unknown): Interaction {
  const valid = packet.safeParse(input);
  if (!valid.success) return old;
  const { session, seq, tMs, state: visitor, gesture: g } = valid.data;
  if (session !== old.session || seq <= old.seq || tMs <= old.tMs) return old;
  if (g === "reset" || !visitor.present)
    return {
      ...owner(session, old.initial),
      seq,
      tMs,
      swaps: g === "reset" ? 0 : old.swaps,
    };
  const near =
    old.state === "near" ? visitor.proximity > 0.45 : visitor.proximity >= 0.65;
  const state: Mode = visitor.count > 1 ? "group" : near ? "near" : "present";
  const eligible = old.state === "near" && state === "near";
  const changed =
    eligible &&
    (g === "swipeLeft" || g === "swipeRight") &&
    tMs - old.lastSwipe >= 800;
  const raised = eligible && g === "raise" && tMs - old.lastRaise >= 1500;
  const variant = changed
    ? old.variant === "gold"
      ? "blue"
      : "gold"
    : old.variant;
  const events = g
    ? [g + (changed || raised ? " accepted" : " ignored"), ...old.events].slice(
        0,
        4,
      )
    : old.events;
  return {
    ...old,
    seq,
    tMs,
    state,
    visitor,
    variant,
    changed,
    events,
    swaps: old.swaps + Number(changed),
    lastSwipe: changed ? tMs : old.lastSwipe,
    lastRaise: raised ? tMs : old.lastRaise,
    shimmer: raised || (state === "near" && old.shimmer),
  };
}
export function logical(i: Interaction, now = i.tMs) {
  const { seq, state, variant, changed, swaps } = i;
  const yawDeg =
    i.visitor.count === 1 ? Number(((2 * i.visitor.x - 1) * 18).toFixed(3)) : 0;
  return {
    seq,
    state,
    variant,
    yawDeg,
    changed,
    flare: i.shimmer && now - i.lastRaise < 600,
    swaps,
  };
}
export function tracePacket(
  session: string,
  row: {
    seq: number;
    tMs: number;
    count: number;
    x: number;
    y?: number;
    proximity: number;
    event: string;
  },
) {
  const { seq, tMs, count, x, y = 0.5, proximity, event } = row;
  return {
    session,
    seq,
    tMs,
    state: { count, x, y, proximity, present: count > 0 },
    gesture: event === "none" ? undefined : event,
  };
}
export const clamp = (n: number) => Math.min(1, Math.max(0, n));
export function drag(dx: number, dy: number, ms: number): Gesture | undefined {
  if (
    ms >= 0 &&
    ms <= 600 &&
    Math.abs(dx) >= 0.25 &&
    Math.abs(dx) >= 2 * Math.abs(dy)
  )
    return dx < 0 ? "swipeLeft" : "swipeRight";
}
