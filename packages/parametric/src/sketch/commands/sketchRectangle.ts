// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    command,
    Dimensions,
    formatMeasurement,
    type IStep,
    type PointSnapData,
    Precision,
    PubSub,
    type ShapeMeshData,
    type SnapResult,
    type XYZ,
} from "@chili3d/core";
import { applyPointAutoConstraints } from "../autoConstraints";
import type { DimensionPreview } from "../editor/sketchAnnotations";
import { ConstraintKind, type SketchPointRef, toUV, toWorld } from "../sketchModel";
import type { SketchSolver } from "../solver";
import { joinLoop, lineRefs } from "../solverEntities";
import { typedOffsetDimensions } from "../typedDimension";
import { SketchMultistepCommand } from "./sketchMultistepCommand";
import { SketchPointStep } from "./sketchPointStep";

/** Axis-aligned rectangle from two diagonal corners: 4 lines + coincident/H/V constraints. */
@command({ key: "sketch.rectangle", icon: "icon-rect" })
export class SketchRectangleCommand extends SketchMultistepCommand {
    constructor() {
        super();
        // As in Shapr3D the tool stays up for the next one; Escape puts it away.
        this.repeatOperation = true;
    }

    getSteps(): IStep[] {
        return [
            new SketchPointStep("prompt.pickFistPoint"),
            new SketchPointStep("prompt.pickOppositeCorner", this.getCornerData),
        ];
    }

    protected executeMainTask(): void {
        const plane = this.editor.node.plane;
        const [u1, v1] = toUV(plane, this.stepDatas[0].point!);
        const [u2, v2] = toUV(plane, this.stepDatas[1].point!);
        if (Math.abs(u2 - u1) < Precision.Distance || Math.abs(v2 - v1) < Precision.Distance) {
            PubSub.default.pub("displayValidation", "Rectangle sides are too small");
            return;
        }

        const solver = this.editor.solver;
        const [top, right, bottom, left] = addRectangle(solver, [u1, v1], [u2, v2]);
        if (this.construction) {
            for (const id of [top, right, bottom, left]) solver.setConstruction(id, true);
        }
        // the two picked corners, and with them the rectangle's diagonal
        const corners: [SketchPointRef, SketchPointRef] = [
            { entityId: left, pointIndex: 0 },
            { entityId: top, pointIndex: 1 },
        ];
        // Snap the two picked corners onto the origin/points/lines/axes; the shape's
        // own four edges are excluded so the corners never snap onto each other.
        applyPointAutoConstraints(solver, corners, [top, right, bottom, left], {
            pointTolerance: this.editor.screenTolerance(),
        });

        // The pick that sets the size takes a pair of offsets rather than a lone number, and
        // here the pair IS the size: the width and the height are the gaps across, between each
        // pair of opposite edges. Nothing to suppress either — a rectangle is axis-aligned by
        // construction, so no hinted H/V can disagree with the numbers typed at it.
        this.solveAndCommit(
            this.hasTypedOffsets(1) ? typedOffsetDimensions([left, right], [top, bottom]) : [],
        );
    }

    private readonly getCornerData = (): PointSnapData => ({
        refPoint: () => this.stepDatas[0].point!,
        dimension: Dimensions.D2,
        preview: this.rectanglePreview,
        prompt: this.cornerPrompt,
    });

    /**
     * The rectangle's size under the cursor: the two offsets this pick is about to state, which
     * for an axis-aligned rectangle are its width and its height. The generic readout would give
     * the distance to the first corner instead — the diagonal, which is no side of anything and
     * says nothing about the shape being drawn.
     */
    private readonly cornerPrompt = (snaped: SnapResult): string => {
        const point = snaped.point;
        if (point === undefined) return "";

        const plane = this.editor.node.plane;
        const [u1, v1] = toUV(plane, this.stepDatas[0].point!);
        const [u2, v2] = toUV(plane, point);
        const width = formatMeasurement("length", Math.abs(u2 - u1));
        const height = formatMeasurement("length", Math.abs(v2 - v1));
        return `${width}, ${height}`;
    };

    private readonly rectanglePreview = (point: XYZ | undefined) => {
        const plane = this.editor.node.plane;
        const first = this.stepDatas[0].point!;
        if (point === undefined) {
            this.showDraftSizes([]);
            this.showDraftFill(undefined);
            return [this.meshPoint(first)];
        }
        const [u1, v1] = toUV(plane, first);
        const [u2, v2] = toUV(plane, point);
        this.showDraftSizes(rectangleSizes([u1, v1], [u2, v2]));
        const corners = [
            toWorld(plane, u1, v1),
            toWorld(plane, u2, v1),
            toWorld(plane, u2, v2),
            toWorld(plane, u1, v2),
        ];
        this.showDraftFill(corners);
        return [
            this.meshPoint(first),
            ...corners.map((corner, i) => this.meshLine(corner, corners[(i + 1) % 4])),
        ];
    };
}

/**
 * The width and the height of an axis-aligned rectangle being drawn, along the two sides at the
 * corner opposite the cursor — so the labels never sit under the pointer.
 */
export function rectangleSizes(anchor: [number, number], cursor: [number, number]): DimensionPreview[] {
    const [u1, v1] = anchor;
    const [u2, v2] = cursor;
    const middle: [number, number] = [(u1 + u2) / 2, (v1 + v2) / 2];
    return [
        { kind: "edge", p1: [u1, v1], p2: [u2, v1], away: middle },
        { kind: "edge", p1: [u1, v1], p2: [u1, v2], away: middle },
    ];
}

export function addRectangle(
    solver: SketchSolver,
    corner1: [number, number],
    corner2: [number, number],
): [number, number, number, number] {
    const [u1, v1] = corner1;
    const [u2, v2] = corner2;
    const top = solver.addLine(u1, v2, u2, v2);
    const right = solver.addLine(u2, v2, u2, v1);
    const bottom = solver.addLine(u2, v1, u1, v1);
    const left = solver.addLine(u1, v1, u1, v2);

    // Each edge's endpoint 1 meets the next edge's endpoint 0.
    joinLoop(solver, [top, right, bottom, left]);
    // the corners are already axis-aligned, so these only keep the rectangle rigid
    for (const [entityId, kind] of [
        [top, ConstraintKind.Horizontal],
        [right, ConstraintKind.Vertical],
        [bottom, ConstraintKind.Horizontal],
        [left, ConstraintKind.Vertical],
    ] as const) {
        solver.addConstraint({
            kind,
            refs: [
                { entityId, pointIndex: 0 },
                { entityId, pointIndex: 1 },
            ],
        });
    }
    return [top, right, bottom, left];
}

/**
 * Rectangle from its centre and one corner, as Shapr3D draws one: the opposite corner mirrors
 * the picked one through the centre. Typed as a pair (`40` `Tab` `30`), the numbers are the
 * whole width and height, not the offsets to the corner.
 */
@command({ key: "sketch.centerRectangle", icon: "icon-rectCenter" })
export class SketchCenterRectangleCommand extends SketchMultistepCommand {
    constructor() {
        super();
        this.repeatOperation = true;
    }

    getSteps(): IStep[] {
        return [
            new SketchPointStep("prompt.pickRectCenter"),
            new SketchPointStep("prompt.pickOppositeCorner", this.getCornerData),
        ];
    }

    protected executeMainTask(): void {
        const plane = this.editor.node.plane;
        const [cu, cv] = toUV(plane, this.stepDatas[0].point!);
        const [hu, hv] = this.halfSize(cu, cv);
        if (Math.abs(hu) < Precision.Distance || Math.abs(hv) < Precision.Distance) {
            PubSub.default.pub("displayValidation", "Rectangle sides are too small");
            return;
        }
        const solver = this.editor.solver;
        const edges = addRectangle(solver, [cu - hu, cv - hv], [cu + hu, cv + hv]);
        if (this.construction) {
            for (const id of edges) solver.setConstruction(id, true);
        }
        const [top, right, bottom, left] = edges;
        this.solveAndCommit(
            this.hasTypedOffsets(1) ? typedOffsetDimensions([left, right], [top, bottom]) : [],
        );
    }

    /** Half the width and height: half the typed sizes, or the corner's offset from the centre. */
    private halfSize(cu: number, cv: number): [number, number] {
        const input = this.stepDatas[1].input;
        if (this.hasTypedOffsets(1) && input !== undefined) {
            return [input.values[0] / 2, input.values[1] / 2];
        }
        const [u, v] = toUV(this.editor.node.plane, this.stepDatas[1].point!);
        return [u - cu, v - cv];
    }

    private readonly getCornerData = (): PointSnapData => ({
        refPoint: () => this.stepDatas[0].point!,
        dimension: Dimensions.D2,
        preview: this.preview,
        prompt: this.sizePrompt,
    });

    private readonly sizePrompt = (snaped: SnapResult): string => {
        if (snaped.point === undefined) return "";
        const plane = this.editor.node.plane;
        const [cu, cv] = toUV(plane, this.stepDatas[0].point!);
        const [u, v] = toUV(plane, snaped.point);
        const width = formatMeasurement("length", 2 * Math.abs(u - cu));
        const height = formatMeasurement("length", 2 * Math.abs(v - cv));
        return `${width}, ${height}`;
    };

    private readonly preview = (point: XYZ | undefined) => {
        const plane = this.editor.node.plane;
        const center = this.stepDatas[0].point!;
        if (point === undefined) {
            this.showDraftSizes([]);
            this.showDraftFill(undefined);
            return [this.meshPoint(center)];
        }
        const [cu, cv] = toUV(plane, center);
        const [u, v] = toUV(plane, point);
        const [du, dv] = [u - cu, v - cv];
        this.showDraftSizes(rectangleSizes([cu - du, cv - dv], [u, v]));
        const corners = [
            toWorld(plane, cu - du, cv - dv),
            toWorld(plane, cu + du, cv - dv),
            toWorld(plane, cu + du, cv + dv),
            toWorld(plane, cu - du, cv + dv),
        ];
        this.showDraftFill(corners);
        return [
            this.meshPoint(center),
            ...corners.map((corner, i) => this.meshLine(corner, corners[(i + 1) % 4])),
        ];
    };
}

type UV = [number, number];

/**
 * The four corners of a rectangle whose first side runs from `a` to `b` and whose second
 * side reaches out to the line through `c` parallel to it (the signed width is `c`'s distance
 * off a→b). Undefined when a→b is too short or `c` lies on its line.
 */
export function threePointRectangle(a: UV, b: UV, c: UV): [UV, UV, UV, UV] | undefined {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (length < Precision.Distance) return undefined;
    const nx = -(b[1] - a[1]) / length;
    const ny = (b[0] - a[0]) / length;
    const width = (c[0] - b[0]) * nx + (c[1] - b[1]) * ny;
    if (Math.abs(width) < Precision.Distance) return undefined;
    const [ox, oy] = [nx * width, ny * width];
    return [a, b, [b[0] + ox, b[1] + oy], [a[0] + ox, a[1] + oy]];
}

/** Four lines through `corners`, joined in a loop, each square to the next. */
function addRotatedRectangle(solver: SketchSolver, corners: [UV, UV, UV, UV]): number[] {
    const edges = corners.map((from, i) => {
        const to = corners[(i + 1) % 4];
        return solver.addLine(from[0], from[1], to[0], to[1]);
    });
    joinLoop(solver, edges);
    for (let i = 0; i < 3; i++) {
        solver.addConstraint({
            kind: ConstraintKind.Perpendicular,
            refs: [...lineRefs(edges[i]), ...lineRefs(edges[i + 1])],
        });
    }
    return edges;
}

/** Rectangle at any angle, as Shapr3D's 3-point rectangle: one side, then how wide. */
@command({ key: "sketch.rectangle3Point", icon: "icon-rect" })
export class SketchRectangle3PointCommand extends SketchMultistepCommand {
    constructor() {
        super();
        this.repeatOperation = true;
    }

    getSteps(): IStep[] {
        return [
            new SketchPointStep("prompt.pickFistPoint"),
            new SketchPointStep("prompt.pickNextPoint", this.getSideData),
            new SketchPointStep("prompt.pickRectWidth", this.getWidthData),
        ];
    }

    protected executeMainTask(): void {
        const corners = threePointRectangle(this.uvOf(0), this.uvOf(1), this.uvOf(2));
        if (corners === undefined) {
            PubSub.default.pub("displayValidation", "Rectangle sides are too small");
            return;
        }
        const solver = this.editor.solver;
        const edges = addRotatedRectangle(solver, corners);
        if (this.construction) {
            for (const id of edges) solver.setConstruction(id, true);
        }
        this.solveAndCommit();
    }

    private readonly getSideData = (): PointSnapData => ({
        refPoint: () => this.stepDatas[0].point!,
        dimension: Dimensions.D1,
        preview: (point) => {
            const first = this.stepDatas[0].point!;
            return point === undefined
                ? [this.meshPoint(first)]
                : [this.meshPoint(first), this.meshLine(first, point)];
        },
    });

    private readonly getWidthData = (): PointSnapData => ({
        refPoint: () => this.stepDatas[1].point!,
        preview: this.preview,
        prompt: (snaped) => {
            if (snaped.point === undefined) return "";
            const plane = this.editor.node.plane;
            const corners = threePointRectangle(this.uvOf(0), this.uvOf(1), toUV(plane, snaped.point));
            if (corners === undefined) return "";
            const [, b, c] = corners;
            return formatMeasurement("length", Math.hypot(c[0] - b[0], c[1] - b[1]));
        },
    });

    private readonly preview = (point: XYZ | undefined) => {
        const plane = this.editor.node.plane;
        const first = this.stepDatas[0].point!;
        const second = this.stepDatas[1].point!;
        const meshes: ShapeMeshData[] = [this.meshPoint(first), this.meshPoint(second)];
        const corners =
            point === undefined
                ? undefined
                : threePointRectangle(this.uvOf(0), this.uvOf(1), toUV(plane, point));
        if (corners === undefined) {
            this.showDraftFill(undefined);
            return point === undefined ? meshes : [...meshes, this.meshLine(first, second)];
        }
        const world = corners.map(([u, v]) => toWorld(plane, u, v));
        this.showDraftFill(world);
        for (let i = 0; i < 4; i++) meshes.push(this.meshLine(world[i], world[(i + 1) % 4]));
        return meshes;
    };
}
