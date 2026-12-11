import type { AlignEdge, ConstraintEntry, Point } from "@meltemi/diagrams-model";
import { messages } from "./messages/index.js";

/** A box the solver may move, given by its centre and size. */
export interface SolverBox {
  center: Point;
  readonly width: number;
  readonly height: number;
  /** Fixed boxes never move: placed ones in `assisted`, every one in `manual`. */
  readonly fixed: boolean;
}

export interface ConstraintConflict {
  readonly entry: ConstraintEntry;
  /** Why it does not hold, in the interface language of the moment it was found. */
  readonly message: string;
}

/** How the solver keeps the boxes it moves clear of the others. */
export interface SolverOptions {
  /**
   * Pushes a box the solver moved off the boxes it lands on, along an axis no constraint holds it
   * on, `spacing` apart. Off by default.
   */
  readonly separate?: boolean;
  /** Two boxes that may overlap, such as boxes on different layers or one inside the other. */
  readonly mayOverlap?: (a: string, b: string) => boolean;
}

const ROUNDS = 20;
const TOLERANCE = 0.5;
/** What moving a box the arrangement left alone costs, beside moving one a constraint moved. */
const UNMOVED_PENALTY = 1e6;

function edgeValue(box: SolverBox, edge: AlignEdge): number {
  switch (edge) {
    case "top":
      return box.center.y - box.height / 2;
    case "middle":
      return box.center.y;
    case "bottom":
      return box.center.y + box.height / 2;
    case "left":
      return box.center.x - box.width / 2;
    case "center":
      return box.center.x;
    case "right":
      return box.center.x + box.width / 2;
  }
}

const horizontalEdge = (edge: AlignEdge) =>
  edge === "left" || edge === "center" || edge === "right";

function setEdge(box: SolverBox, edge: AlignEdge, value: number): void {
  const delta = value - edgeValue(box, edge);
  box.center = horizontalEdge(edge)
    ? { x: box.center.x + delta, y: box.center.y }
    : { x: box.center.x, y: box.center.y + delta };
}

/** The gap between two boxes, edge to edge, along the axis on which they are furthest apart. */
function gap(a: SolverBox, b: SolverBox): { value: number; axis: "x" | "y" } {
  const dx = Math.abs(a.center.x - b.center.x) - (a.width + b.width) / 2;
  const dy = Math.abs(a.center.y - b.center.y) - (a.height + b.height) / 2;
  return dx >= dy ? { value: dx, axis: "x" } : { value: dy, axis: "y" };
}

const along = (box: SolverBox, axis: "x" | "y") => (axis === "x" ? box.center.x : box.center.y);
const extent = (box: SolverBox, axis: "x" | "y") => (axis === "x" ? box.width : box.height);
const moveTo = (box: SolverBox, axis: "x" | "y", value: number) => {
  box.center = axis === "x" ? { x: value, y: box.center.y } : { x: box.center.x, y: value };
};

/** The axes a box may not move along: those an `align` or an `order` holds it on. */
function heldAxes(
  constraints: readonly ConstraintEntry[],
  defaultAxis: "horizontal" | "vertical",
): Map<string, Set<"x" | "y">> {
  const held = new Map<string, Set<"x" | "y">>();
  for (const entry of constraints) {
    let axis: "x" | "y" | null = null;
    if (entry.edge) axis = horizontalEdge(entry.edge) ? "x" : "y";
    else if (entry.kind === "order") {
      axis = (entry.axis ?? defaultAxis) === "horizontal" ? "x" : "y";
    }
    if (axis === null || entry.targets.length < 2) continue;
    for (const id of entry.targets) {
      const axes = held.get(id) ?? new Set();
      axes.add(axis);
      held.set(id, axes);
    }
  }
  return held;
}

/** How far two boxes overlap along each axis; both positive when they overlap. */
function overlap(a: SolverBox, b: SolverBox): { x: number; y: number } {
  return {
    x: (a.width + b.width) / 2 - Math.abs(a.center.x - b.center.x),
    y: (a.height + b.height) / 2 - Math.abs(a.center.y - b.center.y),
  };
}

/**
 * Plans moving `id` along `axis` to `to`, pushing on, in the same direction and `spacing` apart,
 * every box it would then overlap ahead of it. Returns the planned centres, or null when a box in
 * the way is fixed or held on that axis.
 */
function planPush(
  id: string,
  axis: "x" | "y",
  to: number,
  boxes: ReadonlyMap<string, SolverBox>,
  held: ReadonlyMap<string, ReadonlySet<"x" | "y">>,
  spacing: number,
  mayOverlap: ((a: string, b: string) => boolean) | undefined,
  plan: Map<string, number> = new Map(),
): Map<string, number> | null {
  const box = boxes.get(id)!;
  const from = plan.get(id) ?? along(box, axis);
  const direction = Math.sign(to - from);
  plan.set(id, to);
  if (direction === 0) return plan;
  const across = axis === "x" ? "y" : "x";
  for (const [otherId, other] of boxes) {
    if (otherId === id || mayOverlap?.(id, otherId)) continue;
    const crossing =
      (extent(box, across) + extent(other, across)) / 2 -
      Math.abs(along(box, across) - along(other, across));
    if (crossing <= TOLERANCE) continue;
    const at = plan.get(otherId) ?? along(other, axis);
    // Only what lies ahead of where the box was is pushed; what it leaves behind stays.
    if ((at - from) * direction <= 0) continue;
    const reach = (extent(box, axis) + extent(other, axis)) / 2 + spacing;
    if ((at - to) * direction >= reach - TOLERANCE) continue;
    if (other.fixed || held.get(otherId)?.has(axis)) return null;
    if (!planPush(otherId, axis, to + direction * reach, boxes, held, spacing, mayOverlap, plan)) {
      return null;
    }
  }
  return plan;
}

/** How far a plan moves its boxes, in total. */
function planCost(
  plan: ReadonlyMap<string, number>,
  boxes: ReadonlyMap<string, SolverBox>,
  axis: "x" | "y",
): number {
  let cost = 0;
  for (const [id, at] of plan) cost += Math.abs(at - along(boxes.get(id)!, axis));
  return cost;
}

/**
 * Moves apart the overlapping boxes of which the solver moved at least one. One of the two moves
 * along an axis no constraint holds it on, away from the other and `spacing` clear of it, keeping
 * the side it is on, and pushes on the boxes it would land on. The cheapest such move is taken; a
 * box the arrangement left alone moves first only when no moved box can. Returns whether anything
 * moved.
 */
function separate(
  boxes: ReadonlyMap<string, SolverBox>,
  moved: Set<string>,
  held: ReadonlyMap<string, ReadonlySet<"x" | "y">>,
  spacing: number,
  mayOverlap: ((a: string, b: string) => boolean) | undefined,
): boolean {
  const ids = [...boxes.keys()];
  let pushed = false;
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const [aId, bId] = [ids[i]!, ids[j]!];
      if (!moved.has(aId) && !moved.has(bId)) continue;
      const [a, b] = [boxes.get(aId)!, boxes.get(bId)!];
      if (a.fixed && b.fixed) continue;
      const depth = overlap(a, b);
      if (depth.x <= TOLERANCE || depth.y <= TOLERANCE) continue;
      if (mayOverlap?.(aId, bId)) continue;
      let best: { axis: "x" | "y"; plan: Map<string, number>; cost: number } | null = null;
      for (const [id, box, other] of [
        [aId, a, b],
        [bId, b, a],
      ] as const) {
        if (box.fixed) continue;
        for (const axis of ["y", "x"] as const) {
          if (held.get(id)?.has(axis)) continue;
          const offset = along(box, axis) - along(other, axis);
          // Boxes with the same centre on this axis: the later one goes down or right.
          const direction = offset > 0 || (offset === 0 && box === b) ? 1 : -1;
          const reach = (extent(box, axis) + extent(other, axis)) / 2 + spacing;
          const plan = planPush(
            id,
            axis,
            along(other, axis) + direction * reach,
            boxes,
            held,
            spacing,
            mayOverlap,
          );
          if (!plan) continue;
          const cost = planCost(plan, boxes, axis) + (moved.has(id) ? 0 : UNMOVED_PENALTY);
          if (best === null || cost < best.cost) best = { axis, plan, cost };
        }
      }
      if (best === null) continue;
      for (const [id, at] of best.plan) {
        const box = boxes.get(id)!;
        if (Math.abs(at - along(box, best.axis)) <= TOLERANCE) continue;
        moveTo(box, best.axis, at);
        moved.add(id);
        pushed = true;
      }
    }
  }
  return pushed;
}

/**
 * Moves free boxes until every constraint holds, for a bounded number of rounds, and returns the
 * constraints that still do not hold. Fixed boxes never move. With `separate`, a box the solver
 * moves onto another is pushed clear of it along an axis no constraint holds it on.
 */
export function solveConstraints(
  constraints: readonly ConstraintEntry[],
  boxes: ReadonlyMap<string, SolverBox>,
  defaultAxis: "horizontal" | "vertical",
  spacing: number,
  options: SolverOptions = {},
): ConstraintConflict[] {
  const members = (entry: ConstraintEntry) =>
    entry.targets.map((id) => boxes.get(id)).filter((b): b is SolverBox => b !== undefined);
  const start = new Map([...boxes].map(([id, box]) => [id, box.center]));
  const held = options.separate ? heldAxes(constraints, defaultAxis) : new Map();
  const movedIds = new Set<string>();
  for (let round = 0; round < ROUNDS; round++) {
    let moved = false;
    for (const entry of constraints) {
      const list = members(entry);
      if (list.length < 2) continue;
      if (entry.edge) {
        const edge = entry.edge;
        const fixed = list.find((b) => b.fixed);
        const reference = fixed
          ? edgeValue(fixed, edge)
          : list.reduce((sum, b) => sum + edgeValue(b, edge), 0) / list.length;
        for (const box of list) {
          if (!box.fixed && Math.abs(edgeValue(box, edge) - reference) > TOLERANCE) {
            setEdge(box, edge, reference);
            moved = true;
          }
        }
      } else if (entry.kind === "order") {
        const axis = (entry.axis ?? defaultAxis) === "horizontal" ? "x" : "y";
        for (let i = 1; i < list.length; i++) {
          const previous = list[i - 1]!;
          const current = list[i]!;
          const needed = (extent(previous, axis) + extent(current, axis)) / 2 + spacing;
          if (along(current, axis) - along(previous, axis) >= needed - TOLERANCE) continue;
          if (!current.fixed) moveTo(current, axis, along(previous, axis) + needed);
          else if (!previous.fixed) moveTo(previous, axis, along(current, axis) - needed);
          else continue;
          moved = true;
        }
      } else if (entry.kind === "distance" && entry.distance !== null) {
        const [a, b] = list as [SolverBox, SolverBox];
        const current = gap(a, b);
        if (current.value >= entry.distance - TOLERANCE) continue;
        const push = entry.distance - current.value;
        const mover = !b.fixed ? b : !a.fixed ? a : undefined;
        if (!mover) continue;
        const other = mover === b ? a : b;
        const direction = along(mover, current.axis) >= along(other, current.axis) ? 1 : -1;
        moveTo(mover, current.axis, along(mover, current.axis) + direction * push);
        moved = true;
      }
    }
    if (options.separate) {
      for (const [id, box] of boxes) if (box.center !== start.get(id)) movedIds.add(id);
      if (separate(boxes, movedIds, held, spacing, options.mayOverlap)) moved = true;
    }
    if (!moved) break;
  }
  return conflicts(constraints, boxes, defaultAxis);
}

const round = (value: number) => Math.round(value * 10) / 10;

/** Constraints that do not hold for the current boxes. */
function conflicts(
  constraints: readonly ConstraintEntry[],
  boxes: ReadonlyMap<string, SolverBox>,
  defaultAxis: "horizontal" | "vertical",
): ConstraintConflict[] {
  const found: ConstraintConflict[] = [];
  const words = messages().diagnostics;
  for (const entry of constraints) {
    const list = entry.targets.map((id) => [id, boxes.get(id)] as const).filter(([, b]) => b);
    if (list.length < 2) continue;
    if (entry.edge) {
      const edge = entry.edge;
      const values = list.map(([id, b]) => [id, edgeValue(b!, edge)] as const);
      const [firstId, first] = values[0]!;
      const worst = values.reduce((w, v) =>
        Math.abs(v[1] - first) > Math.abs(w[1] - first) ? v : w,
      );
      const difference = Math.abs(worst[1] - first);
      if (difference > TOLERANCE) {
        found.push({
          entry,
          message: words.alignConflict(
            entry.kind,
            entry.targets,
            edge,
            worst[0],
            round(difference),
            firstId,
          ),
        });
      }
    } else if (entry.kind === "order") {
      const axis = (entry.axis ?? defaultAxis) === "horizontal" ? "x" : "y";
      for (let i = 1; i < list.length; i++) {
        const [previousId, previous] = list[i - 1]!;
        const [currentId, current] = list[i]!;
        if (along(current!, axis) <= along(previous!, axis)) {
          found.push({
            entry,
            message: words.orderConflict(entry.targets, currentId, axis, previousId),
          });
          break;
        }
      }
    } else if (entry.kind === "distance" && entry.distance !== null) {
      const [[aId, a], [bId, b]] = list as [[string, SolverBox], [string, SolverBox]];
      const current = gap(a, b).value;
      if (current < entry.distance - TOLERANCE) {
        found.push({
          entry,
          message: words.distanceConflict(aId, bId, round(Math.max(0, current)), entry.distance),
        });
      }
    }
  }
  return found;
}
