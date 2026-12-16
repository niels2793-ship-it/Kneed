// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { Result } from "../foundation/result";
import { Plane, XYZ } from "../math";
import type { IShape, IShapeFactory } from "../shape";

/** Play between the moving surfaces of a print-in-place hinge, in mm. */
export const HINGE_CLEARANCE = 0.4;
/** Wall left round the pin inside a knuckle, in mm. */
const KNUCKLE_WALL = 1.2;

export interface HingeOptions {
    /** Along the pin (x). */
    width: number;
    /** Each leaf, away from the pin (y). */
    leaf: number;
    /** Leaf thickness; the knuckle is twice this across. */
    thickness: number;
    /** Odd, at least 3: the outer two belong to the leaf that carries the pin. */
    knuckles: number;
}

export type HingeProblem = "positive" | "thickness" | "knuckles" | "narrow";

/** Why these options cannot make a hinge, or undefined when they can. */
export function hingeProblem(o: HingeOptions): HingeProblem | undefined {
    if (!(o.width > 0 && o.leaf > 0 && o.thickness > 0)) return "positive";
    if (o.thickness < 2.5 || o.thickness > 20) return "thickness";
    if (!Number.isInteger(o.knuckles) || o.knuckles < 3 || o.knuckles % 2 === 0) return "knuckles";
    if (knuckleWidth(o) < 2) return "narrow";
    return undefined;
}

function knuckleWidth(o: HingeOptions) {
    return (o.width - (o.knuckles - 1) * HINGE_CLEARANCE) / o.knuckles;
}

/** The pin's radius: the knuckle less its wall and the play round the pin. */
export function hingePinRadius(thickness: number) {
    return thickness - KNUCKLE_WALL - HINGE_CLEARANCE;
}

function ok<T>(result: Result<T>, what: string): T {
    if (!result.isOk) throw new Error(`${what}: ${result.error}`);
    return result.value;
}

/**
 * A print-in-place hinge lying flat, pin along x at height `thickness`, leaf A towards -y and
 * leaf B towards +y. Leaf A owns the even knuckles and the pin running through all of them; leaf
 * B owns the odd knuckles, bored out round the pin with `HINGE_CLEARANCE` of play.
 */
export function hinge(f: IShapeFactory, o: HingeOptions): Result<{ a: IShape; b: IShape }> {
    const problem = hingeProblem(o);
    if (problem) return Result.err(problem);
    try {
        const r = o.thickness;
        const c = HINGE_CLEARANCE;
        const w = knuckleWidth(o);
        const box = (x: number, y: number, dx: number, dy: number, dz: number) =>
            ok(f.box(Plane.XY.translateTo(new XYZ(x, y, 0)), dx, dy, dz), "box");
        const rod = (x: number, length: number, radius: number) =>
            ok(f.cylinder(XYZ.unitX, new XYZ(x, 0, r), radius, length), "cylinder");

        const a: IShape[] = [box(0, -o.leaf, o.width, o.leaf - r - c, o.thickness)];
        const b: IShape[] = [box(0, r + c, o.width, o.leaf - r - c, o.thickness)];
        for (let i = 0; i < o.knuckles; i++) {
            const x = i * (w + c);
            const mine = i % 2 === 0 ? a : b;
            const bridge =
                i % 2 === 0 ? box(x, -r - c, w, r + c, o.thickness) : box(x, 0, w, r + c, o.thickness);
            mine.push(rod(x, w, r), bridge);
        }
        a.push(rod(0, o.width, hingePinRadius(r)));
        const leafA = ok(f.booleanFuse([a[0]], a.slice(1), true), "leaf A");
        const leafB = ok(f.booleanFuse([b[0]], b.slice(1), true), "leaf B");
        const bored = ok(f.booleanCut([leafB], [rod(-1, o.width + 2, hingePinRadius(r) + c)]), "bore");
        return Result.ok({ a: leafA, b: bored });
    } catch (e) {
        return Result.err((e as Error).message);
    }
}
