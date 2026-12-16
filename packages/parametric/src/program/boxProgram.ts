// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import type { ParametricOp } from "./parametricProgram";

/** A printable box, in millimetres: outside size, wall (and floor) thickness, and a lid or not. */
export interface BoxOptions {
    length: number;
    width: number;
    height: number;
    wall: number;
    lid: boolean;
}

/** Room between the lid's lip and the box wall, so a printed lid slides in. */
export const LID_CLEARANCE = 0.2;
/** How far the lid's lip reaches into the box. */
export const LID_LIP = 5;
/** Gap between the box and its lid on the bed. */
export const LID_GAP = 10;

/** Why these options make no box; undefined when they do. */
export function boxProblem(o: BoxOptions): string | undefined {
    const sizes = [o.length, o.width, o.height, o.wall];
    if (sizes.some((v) => !Number.isFinite(v) || v <= 0)) return "positive";
    if (2 * o.wall >= Math.min(o.length, o.width) || o.wall >= o.height) return "wall";
    if (o.lid && 2 * (o.wall + LID_CLEARANCE + o.wall) >= Math.min(o.length, o.width)) return "wall";
    return undefined;
}

function rect(cx: number, cy: number, length: number, width: number) {
    const [x0, y0, x1, y1] = [cx - length / 2, cy - width / 2, cx + length / 2, cy + width / 2];
    return [
        { type: "line" as const, params: [x0, y0, x1, y0] },
        { type: "line" as const, params: [x1, y0, x1, y1] },
        { type: "line" as const, params: [x1, y1, x0, y1] },
        { type: "line" as const, params: [x0, y1, x0, y0] },
    ];
}

/**
 * The program for a box standing on the bed, centred on it: a block hollowed from the floor up,
 * and — when asked — a lid beside it, printed upside down: a plate with a lip that fits inside
 * the box's opening with `LID_CLEARANCE` all round.
 */
export function boxProgram(o: BoxOptions): ParametricOp[] {
    const inner = { length: o.length - 2 * o.wall, width: o.width - 2 * o.wall };
    const ops: ParametricOp[] = [
        { op: "sketch", id: "boxOutside", entities: rect(0, 0, o.length, o.width) },
        { op: "extrude", id: "box", name: "Doos", sketch: "boxOutside", depth: o.height },
        { op: "sketch", id: "boxInside", entities: rect(0, 0, inner.length, inner.width) },
        {
            op: "extrude",
            id: "boxHollow",
            sketch: "boxInside",
            depth: o.height,
            startOffset: o.wall,
            body: "box",
            operation: "cut",
        },
    ];
    if (!o.lid) return ops;
    const cx = o.length + LID_GAP;
    const lip = { length: inner.length - 2 * LID_CLEARANCE, width: inner.width - 2 * LID_CLEARANCE };
    const lipInside = { length: lip.length - 2 * o.wall, width: lip.width - 2 * o.wall };
    return [
        ...ops,
        { op: "sketch", id: "lidPlate", entities: rect(cx, 0, o.length, o.width) },
        { op: "extrude", id: "lid", name: "Deksel", sketch: "lidPlate", depth: o.wall },
        { op: "sketch", id: "lidLip", entities: rect(cx, 0, lip.length, lip.width) },
        {
            op: "extrude",
            id: "lidLipSolid",
            sketch: "lidLip",
            depth: LID_LIP,
            startOffset: o.wall,
            body: "lid",
            operation: "fuse",
        },
        { op: "sketch", id: "lidLipInside", entities: rect(cx, 0, lipInside.length, lipInside.width) },
        {
            op: "extrude",
            id: "lidLipHollow",
            sketch: "lidLipInside",
            depth: LID_LIP,
            startOffset: o.wall,
            body: "lid",
            operation: "cut",
        },
    ];
}
