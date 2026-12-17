// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    command,
    Dimensions,
    type IStep,
    Precision,
    PubSub,
    type ShapeMeshData,
    type XYZ,
} from "@chili3d/core";
import { applyPointAutoConstraints } from "../autoConstraints";
import type { DimensionPreview } from "../editor/sketchAnnotations";
import { ConstraintKind, type SketchPointRef, toUV, toWorld } from "../sketchModel";
import type { SketchSolver } from "../solver";
import { arcStartRef, centerRef, tangentConstraintFor } from "../solverEntities";
import { SketchMultistepCommand } from "./sketchMultistepCommand";
import { type SketchPointSnapData, SketchPointStep } from "./sketchPointStep";

type UV = [number, number];

/**
 * The four corners of a slot around the centres `c1`→`c2` with half-width `r`, in loop order:
 * c1 side up, c2 side up, c2 side down, c1 side down. Undefined when the centres coincide.
 */
export function slotCorners(c1: UV, c2: UV, r: number): [UV, UV, UV, UV] | undefined {
    const length = Math.hypot(c2[0] - c1[0], c2[1] - c1[1]);
    if (length < Precision.Distance || r < Precision.Distance) return undefined;
    const nx = -(c2[1] - c1[1]) / length;
    const ny = (c2[0] - c1[0]) / length;
    return [
        [c1[0] + nx * r, c1[1] + ny * r],
        [c2[0] + nx * r, c2[1] + ny * r],
        [c2[0] - nx * r, c2[1] - ny * r],
        [c1[0] - nx * r, c1[1] - ny * r],
    ];
}

/**
 * A slot's live sizes: its length, centre to centre, along the side `slotCorners` puts last,
 * and its width read across the far end's cap, labelled beyond the other side.
 */
export function slotSizes(c1: UV, c2: UV, corners: [UV, UV, UV, UV]): DimensionPreview[] {
    const [p1, p2, p3, p4] = corners;
    const middle: UV = [(c1[0] + c2[0]) / 2, (c1[1] + c2[1]) / 2];
    const reach = 1.6;
    return [
        { kind: "edge", p1: p4, p2: p3, away: middle },
        {
            kind: "distance",
            p1: p2,
            p2: p3,
            position: [c2[0] + (p2[0] - c2[0]) * reach, c2[1] + (p2[1] - c2[1]) * reach],
        },
    ];
}

/** The slot's lines and arcs in the solver, joined, tangent and of equal radius. */
export function addSlot(solver: SketchSolver, c1: UV, c2: UV, r: number): number[] | undefined {
    const corners = slotCorners(c1, c2, r);
    if (corners === undefined) return undefined;
    const [p1, p2, p3, p4] = corners;
    // arcs run counter-clockwise from start to end, which puts both on the outside
    const bottom = solver.addLine(p4[0], p4[1], p3[0], p3[1]);
    const arc2 = solver.addArc(c2[0], c2[1], p3[0], p3[1], p2[0], p2[1]);
    const top = solver.addLine(p2[0], p2[1], p1[0], p1[1]);
    const arc1 = solver.addArc(c1[0], c1[1], p1[0], p1[1], p4[0], p4[1]);

    const joins: [SketchPointRef, SketchPointRef][] = [
        [
            { entityId: bottom, pointIndex: 1 },
            { entityId: arc2, pointIndex: 1 },
        ],
        [
            { entityId: arc2, pointIndex: 2 },
            { entityId: top, pointIndex: 0 },
        ],
        [
            { entityId: top, pointIndex: 1 },
            { entityId: arc1, pointIndex: 1 },
        ],
        [
            { entityId: arc1, pointIndex: 2 },
            { entityId: bottom, pointIndex: 0 },
        ],
    ];
    for (const refs of joins) solver.addConstraint({ kind: ConstraintKind.P2PCoincident, refs });
    for (const [line, arc] of [
        [bottom, arc2],
        [top, arc2],
        [top, arc1],
        [bottom, arc1],
    ]) {
        const tangent = tangentConstraintFor("line", line, "arc", arc);
        if (tangent !== undefined) solver.addConstraint(tangent);
    }
    solver.addConstraint({
        kind: ConstraintKind.EqualArcRadius,
        refs: [centerRef(arc1), arcStartRef(arc1), centerRef(arc2), arcStartRef(arc2)],
    });
    return [bottom, arc2, top, arc1];
}

/** Slot (sleuf): first centre → second centre → width, as Fusion's centre-to-centre slot. */
@command({ key: "sketch.slot", icon: "icon-slot" })
export class SketchSlotCommand extends SketchMultistepCommand {
    constructor() {
        super();
        this.repeatOperation = true;
    }

    getSteps(): IStep[] {
        return [
            new SketchPointStep("prompt.pickCircleCenter"),
            new SketchPointStep("prompt.pickSlotEnd", this.getEndData),
            new SketchPointStep("prompt.pickSlotWidth", this.getWidthData),
        ];
    }

    protected executeMainTask(): void {
        const solver = this.editor.solver;
        const r = this.radiusTo(this.stepDatas[2].point!);
        const ids = addSlot(solver, this.uvOf(0), this.uvOf(1), r);
        if (ids === undefined) {
            PubSub.default.pub("displayValidation", "Slot is too small");
            return;
        }
        if (this.construction) for (const id of ids) solver.setConstruction(id, true);
        const [, arc2, , arc1] = ids;
        applyPointAutoConstraints(solver, [centerRef(arc1), centerRef(arc2)], ids, {
            pointTolerance: this.editor.screenTolerance(),
        });
        this.solveAndCommit();
    }

    /** Half the width: how far the third pick lies from the second centre. */
    private radiusTo(point: XYZ): number {
        const [x, y] = toUV(this.editor.node.plane, point);
        const [cx, cy] = this.uvOf(1);
        return Math.hypot(x - cx, y - cy);
    }

    private readonly getEndData = (): SketchPointSnapData => ({
        refPoint: () => this.stepDatas[0].point!,
        dimension: Dimensions.D1,
        preview: (point) => {
            const first = this.meshPoint(this.stepDatas[0].point!);
            if (point === undefined) {
                this.showDraftSizes([]);
                return [first];
            }
            const plane = this.editor.node.plane;
            this.showDraftSizes([{ kind: "edge", p1: this.uvOf(0), p2: toUV(plane, point) }]);
            return [first, this.meshLine(this.stepDatas[0].point!, point)];
        },
    });

    private readonly getWidthData = (): SketchPointSnapData => ({
        refPoint: () => this.stepDatas[1].point!,
        dimension: Dimensions.D1,
        // a typed value is the slot's width, the pick sets half of it
        distanceScale: 0.5,
        preview: this.slotPreview,
        prompt: (snaped) => (snaped.point ? `↔ ${(2 * this.radiusTo(snaped.point)).toFixed(2)}` : ""),
    });

    private readonly slotPreview = (point: XYZ | undefined) => {
        const plane = this.editor.node.plane;
        const c1 = this.stepDatas[0].point!;
        const c2 = this.stepDatas[1].point!;
        const meshes: ShapeMeshData[] = [this.meshPoint(c1), this.meshPoint(c2)];
        const corners = point && slotCorners(this.uvOf(0), this.uvOf(1), this.radiusTo(point));
        this.showDraftSizes(corners ? slotSizes(this.uvOf(0), this.uvOf(1), corners) : []);
        if (!corners) return meshes;
        const [p1, p2, p3, p4] = corners.map(([u, v]) => toWorld(plane, u, v));
        meshes.push(
            this.meshLine(p4, p3),
            this.meshLine(p2, p1),
            this.meshCreatedShape("arc", plane.normal, c2, p3, 180),
            this.meshCreatedShape("arc", plane.normal, c1, p1, 180),
        );
        return meshes;
    };
}
