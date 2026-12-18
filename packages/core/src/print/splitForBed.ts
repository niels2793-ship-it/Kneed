// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { Result } from "../foundation/result";
import { Matrix4, Plane, XYZ } from "../math";
import type { IShape, IShapeFactory } from "../shape";

/** Room left between the pieces so they can be told apart and picked one by one. */
export const SPLIT_GAP = 10;

export interface SplitPlan {
    /** 0 = x, 1 = y, 2 = z. */
    axis: 0 | 1 | 2;
    pieces: number;
}

/**
 * How a part of this size is cut so every piece stays within `max` mm: across its longest side,
 * into as few equal pieces as that takes. Undefined when the part already fits.
 */
export function splitPlan(size: readonly [number, number, number], max: number): SplitPlan | undefined {
    const axis = size.indexOf(Math.max(...size)) as 0 | 1 | 2;
    const pieces = Math.ceil(size[axis] / max - 1e-9);
    return pieces > 1 ? { axis, pieces } : undefined;
}

const component = (point: XYZ, axis: number) => [point.x, point.y, point.z][axis];
const along = (axis: number, value: number) =>
    new XYZ(axis === 0 ? value : 0, axis === 1 ? value : 0, axis === 2 ? value : 0);

/**
 * The part (already in world space) cut into equal slabs across `plan.axis`; each piece is moved
 * `SPLIT_GAP` further along that axis than the one before, so the cut stays easy to see.
 */
export function splitShape(factory: IShapeFactory, shape: IShape, plan: SplitPlan): Result<IShape[]> {
    const box = shape.boundingBox();
    const min = new XYZ(box.min.x, box.min.y, box.min.z);
    const max = new XYZ(box.max.x, box.max.y, box.max.z);
    const size = max.sub(min);
    const margin = 1;
    const step = component(size, plan.axis) / plan.pieces;
    const pieces: IShape[] = [];
    for (let i = 0; i < plan.pieces; i++) {
        const slabSize = [size.x + 2 * margin, size.y + 2 * margin, size.z + 2 * margin];
        slabSize[plan.axis] = step;
        const origin = min.sub(new XYZ(margin, margin, margin)).add(along(plan.axis, margin + i * step));
        const slab = factory.box(Plane.XY.translateTo(origin), slabSize[0], slabSize[1], slabSize[2]);
        if (!slab.isOk) return Result.err(slab.error);
        const piece = factory.booleanCommon([shape], [slab.value]);
        if (!piece.isOk) return Result.err(piece.error);
        const shift = along(plan.axis, i * SPLIT_GAP);
        pieces.push(piece.value.transformedMul(Matrix4.fromTranslation(shift.x, shift.y, shift.z)));
    }
    return Result.ok(pieces);
}

/**
 * Alignment pins for the pieces: a blind hole on both sides of each cut, and a loose pin that
 * fits them, printed lying down. The hole is a little wider than the pin, so it goes in by hand
 * and a drop of glue holds it.
 */
export const PIN = { hole: 4.4, pin: 4, depth: 6 } as const;

/** Material kept round a pin hole, so the wall beside it does not break out. */
const PIN_WALL = 1.2;

/** Points across the cut where a pin hole fits whole in the material: the two farthest apart. */
export function pinPoints(shape: IShape, axis: 0 | 1 | 2, at: number): XYZ[] {
    const box = shape.boundingBox();
    const [u, v] = [0, 1, 2].filter((a) => a !== axis);
    const min = [box.min.x, box.min.y, box.min.z];
    const max = [box.max.x, box.max.y, box.max.z];
    const fits: XYZ[] = [];
    const steps = 9;
    for (let i = 1; i < steps; i++) {
        for (let j = 1; j < steps; j++) {
            const coords = [0, 0, 0];
            coords[axis] = at;
            coords[u] = min[u] + ((max[u] - min[u]) * i) / steps;
            coords[v] = min[v] + ((max[v] - min[v]) * j) / steps;
            const point = new XYZ(coords[0], coords[1], coords[2]);
            if (holeFits(shape, point, axis, u, v)) fits.push(point);
        }
    }
    return farthestPair(fits);
}

function holeFits(shape: IShape, center: XYZ, axis: number, u: number, v: number): boolean {
    const reach = PIN.hole / 2 + PIN_WALL;
    for (const depth of [-PIN.depth - PIN_WALL, 0, PIN.depth + PIN_WALL]) {
        const middle = center.add(along(axis, depth));
        if (!shape.containsPoint(middle)) return false;
        if (depth !== 0) continue;
        for (let k = 0; k < 8; k++) {
            const angle = (k * Math.PI) / 4;
            const ring = middle.add(along(u, reach * Math.cos(angle))).add(along(v, reach * Math.sin(angle)));
            if (!shape.containsPoint(ring)) return false;
        }
    }
    return true;
}

function farthestPair(points: XYZ[]): XYZ[] {
    if (points.length < 2) return points;
    let best: [XYZ, XYZ] = [points[0], points[1]];
    let far = -1;
    for (let i = 0; i < points.length; i++) {
        for (let j = i + 1; j < points.length; j++) {
            const distance = points[i].distanceTo(points[j]);
            if (distance > far) [far, best] = [distance, [points[i], points[j]]];
        }
    }
    // two holes closer than a pin's own width would run into each other: one is enough then
    return far > PIN.hole + 2 * PIN_WALL ? best : [best[0]];
}

/**
 * The part with a pin hole across every cut of `plan`, how many holes (= pins) it got, and where
 * they sit on each cut. `fixed` drills only the piece above each cut: the piece below gets the pin
 * printed on (`addPegs`), so nothing is glued and nothing is lost.
 */
export function drillPinHoles(
    factory: IShapeFactory,
    shape: IShape,
    plan: SplitPlan,
    fixed = false,
): Result<{ shape: IShape; pins: number; cuts: XYZ[][] }> {
    const box = shape.boundingBox();
    const start = component(new XYZ(box.min.x, box.min.y, box.min.z), plan.axis);
    const step = (component(new XYZ(box.max.x, box.max.y, box.max.z), plan.axis) - start) / plan.pieces;
    const holes: IShape[] = [];
    const cuts: XYZ[][] = [];
    for (let i = 1; i < plan.pieces; i++) {
        const points = pinPoints(shape, plan.axis, start + i * step);
        cuts.push(points);
        for (const point of points) {
            const base = fixed ? point : point.sub(along(plan.axis, PIN.depth));
            const length = fixed ? PIN.depth : 2 * PIN.depth;
            const hole = factory.cylinder(along(plan.axis, 1), base, PIN.hole / 2, length);
            if (!hole.isOk) return Result.err(hole.error);
            holes.push(hole.value);
        }
    }
    if (holes.length === 0) return Result.ok({ shape, pins: 0, cuts });
    const drilled = factory.booleanCut([shape], holes);
    return drilled.isOk
        ? Result.ok({ shape: drilled.value, pins: holes.length, cuts })
        : Result.err(drilled.error);
}

/** A fixed pin stands this much shorter than its hole is deep, so the pieces close fully. */
export const PEG_SHORT = 0.5;

/**
 * Fixed pins: each piece below a cut gets its pins printed on, standing out of the cut face into
 * the holes of the piece above. `pieces` are as `splitShape` laid them out, gaps included.
 */
export function addPegs(
    factory: IShapeFactory,
    pieces: readonly IShape[],
    plan: SplitPlan,
    cuts: readonly XYZ[][],
): Result<IShape[]> {
    const result = [...pieces];
    for (let i = 0; i < cuts.length && i < pieces.length - 1; i++) {
        if (cuts[i].length === 0) continue;
        const pegs: IShape[] = [];
        for (const point of cuts[i]) {
            // the piece below this cut moved i gaps along; a hair into it so the fuse is one solid
            const base = point.add(along(plan.axis, i * SPLIT_GAP - 0.01));
            const peg = factory.cylinder(along(plan.axis, 1), base, PIN.pin / 2, PIN.depth - PEG_SHORT);
            if (!peg.isOk) return Result.err(peg.error);
            pegs.push(peg.value);
        }
        const fused = factory.booleanFuse([pieces[i]], pegs, true);
        if (!fused.isOk) return Result.err(fused.error);
        result[i] = fused.value;
    }
    return Result.ok(result);
}

/** `count` loose pins lying in a row in front of `box`, on its floor, ready to print. */
export function pinShapes(
    factory: IShapeFactory,
    count: number,
    box: { min: { x: number; y: number; z: number } },
): Result<IShape[]> {
    const pins: IShape[] = [];
    // a pin 1 mm shorter than both holes together, so the two pieces close fully
    const length = 2 * PIN.depth - 1;
    for (let i = 0; i < count; i++) {
        const center = new XYZ(box.min.x, box.min.y - SPLIT_GAP - i * (PIN.pin + 4), box.min.z + PIN.pin / 2);
        const pin = factory.cylinder(XYZ.unitX, center, PIN.pin / 2, length);
        if (!pin.isOk) return Result.err(pin.error);
        pins.push(pin.value);
    }
    return Result.ok(pins);
}
