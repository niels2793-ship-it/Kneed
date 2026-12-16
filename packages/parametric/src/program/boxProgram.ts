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
    /** Radius of the four upright corners outside; 0 (or absent) keeps them sharp. */
    corner?: number;
    /** Compartments along the length and the width; 1 (or absent) means no dividers. */
    cellsX?: number;
    cellsY?: number;
}

/** The most compartments a box takes along one side. */
export const MAX_CELLS = 20;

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
    const corner = o.corner ?? 0;
    if (!Number.isFinite(corner) || corner < 0 || 2 * corner > Math.min(o.length, o.width)) return "corner";
    for (const cells of [o.cellsX ?? 1, o.cellsY ?? 1]) {
        if (!Number.isInteger(cells) || cells < 1 || cells > MAX_CELLS) return "cells";
    }
    const innerMin = Math.min(o.length, o.width) - 2 * o.wall;
    const cellsMax = Math.max(o.cellsX ?? 1, o.cellsY ?? 1);
    if (cellsMax > 1 && innerMin / cellsMax <= o.wall) return "cells";
    return undefined;
}

/**
 * The outline of a `length` × `width` rectangle around (cx, cy), counter-clockwise; with a
 * `radius` its corners are quarter arcs (arc params: centre, start, end — counter-clockwise).
 */
function rect(cx: number, cy: number, length: number, width: number, radius = 0) {
    const [x0, y0, x1, y1] = [cx - length / 2, cy - width / 2, cx + length / 2, cy + width / 2];
    const r = Math.min(radius, length / 2, width / 2);
    if (r < 1e-6) {
        return [
            { type: "line" as const, params: [x0, y0, x1, y0] },
            { type: "line" as const, params: [x1, y0, x1, y1] },
            { type: "line" as const, params: [x1, y1, x0, y1] },
            { type: "line" as const, params: [x0, y1, x0, y0] },
        ];
    }
    const line = (params: number[]) => ({ type: "line" as const, params });
    const arc = (params: number[]) => ({ type: "arc" as const, params });
    return [
        line([x0 + r, y0, x1 - r, y0]),
        arc([x1 - r, y0 + r, x1 - r, y0, x1, y0 + r]),
        line([x1, y0 + r, x1, y1 - r]),
        arc([x1 - r, y1 - r, x1, y1 - r, x1 - r, y1]),
        line([x1 - r, y1, x0 + r, y1]),
        arc([x0 + r, y1 - r, x0 + r, y1, x0, y1 - r]),
        line([x0, y1 - r, x0, y0 + r]),
        arc([x0 + r, y0 + r, x0, y0 + r, x0 + r, y0]),
    ].filter(
        (e) => e.type === "arc" || Math.hypot(e.params[2] - e.params[0], e.params[3] - e.params[1]) > 1e-6,
    );
}

/**
 * The walls between compartments: one sketch per direction (its strips never cross each
 * other), standing on the floor; with a lid they stop `LID_LIP` + clearance below the rim so
 * the lid's lip still goes in.
 */
function dividers(o: BoxOptions, inner: { length: number; width: number }): ParametricOp[] {
    const top = o.lid ? o.height - LID_LIP - 1 : o.height;
    const ops: ParametricOp[] = [];
    const strips = (id: string, count: number, along: "x" | "y") => {
        if (count <= 1) return;
        const span = along === "x" ? inner.length : inner.width;
        const entities = [];
        for (let i = 1; i < count; i++) {
            const at = -span / 2 + (span * i) / count;
            entities.push(
                ...(along === "x"
                    ? rect(at, 0, o.wall, inner.width + o.wall)
                    : rect(0, at, inner.length + o.wall, o.wall)),
            );
        }
        ops.push(
            { op: "sketch", id, entities },
            {
                op: "extrude",
                id: `${id}Solid`,
                sketch: id,
                depth: top - o.wall,
                startOffset: o.wall,
                body: "box",
                operation: "fuse",
            },
        );
    };
    strips("dividersX", o.cellsX ?? 1, "x");
    strips("dividersY", o.cellsY ?? 1, "y");
    return ops;
}

/**
 * The program for a box standing on the bed, centred on it: a block hollowed from the floor up,
 * and — when asked — a lid beside it, printed upside down: a plate with a lip that fits inside
 * the box's opening with `LID_CLEARANCE` all round.
 */
export function boxProgram(o: BoxOptions): ParametricOp[] {
    const inner = { length: o.length - 2 * o.wall, width: o.width - 2 * o.wall };
    const corner = o.corner ?? 0;
    /** The corner radius `inset` mm inside the outside wall: concentric, so walls stay even. */
    const r = (inset: number) => Math.max(corner - inset, 0);
    const ops: ParametricOp[] = [
        { op: "sketch", id: "boxOutside", entities: rect(0, 0, o.length, o.width, corner) },
        { op: "extrude", id: "box", name: "Doos", sketch: "boxOutside", depth: o.height },
        { op: "sketch", id: "boxInside", entities: rect(0, 0, inner.length, inner.width, r(o.wall)) },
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
    ops.push(...dividers(o, inner));
    if (!o.lid) return ops;
    const cx = o.length + LID_GAP;
    const lip = { length: inner.length - 2 * LID_CLEARANCE, width: inner.width - 2 * LID_CLEARANCE };
    const lipInside = { length: lip.length - 2 * o.wall, width: lip.width - 2 * o.wall };
    return [
        ...ops,
        { op: "sketch", id: "lidPlate", entities: rect(cx, 0, o.length, o.width, corner) },
        { op: "extrude", id: "lid", name: "Deksel", sketch: "lidPlate", depth: o.wall },
        {
            op: "sketch",
            id: "lidLip",
            entities: rect(cx, 0, lip.length, lip.width, r(o.wall + LID_CLEARANCE)),
        },
        {
            op: "extrude",
            id: "lidLipSolid",
            sketch: "lidLip",
            depth: LID_LIP,
            startOffset: o.wall,
            body: "lid",
            operation: "fuse",
        },
        {
            op: "sketch",
            id: "lidLipInside",
            entities: rect(cx, 0, lipInside.length, lipInside.width, r(2 * o.wall + LID_CLEARANCE)),
        },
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
