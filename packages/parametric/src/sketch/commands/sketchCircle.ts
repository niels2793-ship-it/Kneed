// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { command, Dimensions, type IStep, PubSub, type ShapeMeshData, type XYZ } from "@chili3d/core";
import type { TentativeEntity } from "../autoConstraints";
import { ConstraintKind, type SketchConstraintData, toUV, toWorld } from "../sketchModel";
import { diameterSize } from "./draftSizes";
import { threePointArc } from "./sketchArc3Point";
import { SketchMultistepCommand } from "./sketchMultistepCommand";
import { type SketchPointSnapData, SketchPointStep } from "./sketchPointStep";

/** A circle's radius dimension, shown as the diameter it was typed as. */
function asDiameters(dimensions: Omit<SketchConstraintData, "id">[]): Omit<SketchConstraintData, "id">[] {
    return dimensions.map((x) => (x.kind === ConstraintKind.Radius ? { ...x, display: "diameter" } : x));
}

/** Circle params in sketch uv: `center` and the radius out to a rim point `rim`. */
function circleParams(center: [number, number], rim: [number, number]): [number, number, number] {
    return [center[0], center[1], Math.hypot(rim[0] - center[0], rim[1] - center[1])];
}

@command({ key: "sketch.circle", icon: "icon-circle" })
export class SketchCircleCommand extends SketchMultistepCommand {
    constructor() {
        super();
        // As in Shapr3D the tool stays up for the next one; Escape puts it away.
        this.repeatOperation = true;
    }

    getSteps(): IStep[] {
        return [
            new SketchPointStep("prompt.pickCircleCenter"),
            new SketchPointStep("prompt.pickDiameter", this.getRadiusData),
        ];
    }

    protected executeMainTask(): void {
        const [cx, cy, radius] = circleParams(this.uvOf(0), this.uvOf(1));
        this.commitNewEntity(this.editor.solver.addCircle(cx, cy, radius));
    }

    /** The number was typed as a diameter, so the dimension it leaves reads as one: Ø20, not R10. */
    protected override typedDimensions(entityId: number): Omit<SketchConstraintData, "id">[] {
        return asDiameters(super.typedDimensions(entityId));
    }

    private readonly getRadiusData = (): SketchPointSnapData => ({
        refPoint: () => this.stepDatas[0].point!,
        dimension: Dimensions.D1,
        // Typed and shown as a diameter, as in Shapr3D: what a print's hole is measured by.
        distanceScale: 0.5,
        roundDistance: true,
        prompt: (snaped) => {
            const radius =
                snaped.refPoint?.distanceTo(snaped.point!) ??
                this.stepDatas[0].point!.distanceTo(snaped.point!);
            return `Ø ${(2 * radius).toFixed(2)}`;
        },
        preview: this.circlePreview,
        tentative: (probe) => ({ type: "circle", params: circleParams(this.uvOf(0), probe) }),
    });

    private readonly circlePreview = (point: XYZ | undefined) => {
        const center = this.stepDatas[0].point!;
        if (point === undefined) {
            this.showDraftSizes([]);
            this.showDraftFill(undefined);
            return [this.meshPoint(center)];
        }
        const plane = this.editor.node.plane;
        this.showDraftSizes([diameterSize(toUV(plane, center), toUV(plane, point))]);
        const [cu, cv] = toUV(plane, center);
        this.showDraftCircleFill(cu, cv, plane.projectDistance(center, point));
        return [
            this.meshPoint(center),
            this.meshLine(center, point),
            this.meshCreatedShape("circle", plane.normal, center, plane.projectDistance(center, point)),
        ];
    };
}

/** Circle params (centre, radius) through three points; undefined when they are on one line. */
export function threePointCircle(
    a: [number, number],
    b: [number, number],
    c: [number, number],
): [number, number, number] | undefined {
    const params = threePointArc(a, b, c);
    if (params === undefined) return undefined;
    const [cx, cy] = params;
    return [cx, cy, Math.hypot(a[0] - cx, a[1] - cy)];
}

/** Circle through three points on its rim, as Shapr3D's 3-point circle. */
@command({ key: "sketch.circle3Point", icon: "icon-circle" })
export class SketchCircle3PointCommand extends SketchMultistepCommand {
    constructor() {
        super();
        this.repeatOperation = true;
    }

    getSteps(): IStep[] {
        return [
            new SketchPointStep("prompt.pickFistPoint"),
            new SketchPointStep("prompt.pickNextPoint", this.getSecondData),
            new SketchPointStep("prompt.pickCircleThird", this.getThirdData),
        ];
    }

    protected executeMainTask(): void {
        const params = threePointCircle(this.uvOf(0), this.uvOf(1), this.uvOf(2));
        if (params === undefined) {
            PubSub.default.pub("displayValidation", "The three points are on one line");
            return;
        }
        this.commitNewEntity(this.editor.solver.addCircle(...params));
    }

    private readonly getSecondData = (): SketchPointSnapData => ({
        refPoint: () => this.stepDatas[0].point!,
        dimension: Dimensions.D1,
        preview: (point) => {
            const first = this.stepDatas[0].point!;
            return point === undefined
                ? [this.meshPoint(first)]
                : [this.meshPoint(first), this.meshLine(first, point)];
        },
    });

    private readonly getThirdData = (): SketchPointSnapData => ({
        refPoint: () => this.stepDatas[1].point!,
        preview: this.circlePreview,
        tentative: (probe): TentativeEntity | undefined => {
            const params = threePointCircle(this.uvOf(0), this.uvOf(1), probe);
            return params === undefined ? undefined : { type: "circle", params };
        },
    });

    private readonly circlePreview = (point: XYZ | undefined) => {
        const plane = this.editor.node.plane;
        const first = this.stepDatas[0].point!;
        const second = this.stepDatas[1].point!;
        const meshes: ShapeMeshData[] = [this.meshPoint(first), this.meshPoint(second)];
        const params =
            point === undefined
                ? undefined
                : threePointCircle(this.uvOf(0), this.uvOf(1), toUV(plane, point));
        if (params === undefined) {
            this.showDraftFill(undefined);
            return point === undefined ? meshes : [...meshes, this.meshLine(first, second)];
        }
        const [cx, cy, radius] = params;
        this.showDraftCircleFill(cx, cy, radius);
        meshes.push(this.meshCreatedShape("circle", plane.normal, toWorld(plane, cx, cy), radius));
        return meshes;
    };
}

/** Circle params whose diameter runs from `a` to `b`. */
export function twoPointCircle(a: [number, number], b: [number, number]): [number, number, number] {
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(b[0] - a[0], b[1] - a[1]) / 2];
}

/** Circle across two points: the ends of its diameter, as Shapr3D's 2-point circle. */
@command({ key: "sketch.circle2Point", icon: "icon-circle" })
export class SketchCircle2PointCommand extends SketchMultistepCommand {
    constructor() {
        super();
        this.repeatOperation = true;
    }

    getSteps(): IStep[] {
        return [
            new SketchPointStep("prompt.pickFistPoint"),
            new SketchPointStep("prompt.pickDiameter", this.getSecondData),
        ];
    }

    protected executeMainTask(): void {
        const params = twoPointCircle(this.uvOf(0), this.uvOf(1));
        if (params[2] <= 0) return;
        this.commitNewEntity(this.editor.solver.addCircle(...params));
    }

    /** The number was typed as a diameter, so the dimension it leaves reads as one: Ø20, not R10. */
    protected override typedDimensions(entityId: number): Omit<SketchConstraintData, "id">[] {
        return asDiameters(super.typedDimensions(entityId));
    }

    private readonly getSecondData = (): SketchPointSnapData => ({
        refPoint: () => this.stepDatas[0].point!,
        dimension: Dimensions.D1,
        prompt: (snaped) => `Ø ${this.stepDatas[0].point!.distanceTo(snaped.point!).toFixed(2)}`,
        preview: this.circlePreview,
        tentative: (probe) => ({ type: "circle", params: twoPointCircle(this.uvOf(0), probe) }),
    });

    private readonly circlePreview = (point: XYZ | undefined) => {
        const plane = this.editor.node.plane;
        const first = this.stepDatas[0].point!;
        if (point === undefined) {
            this.showDraftFill(undefined);
            return [this.meshPoint(first)];
        }
        const [cx, cy, radius] = twoPointCircle(this.uvOf(0), toUV(plane, point));
        this.showDraftCircleFill(cx, cy, radius);
        const meshes: ShapeMeshData[] = [this.meshPoint(first), this.meshLine(first, point)];
        if (radius > 0) {
            meshes.push(this.meshCreatedShape("circle", plane.normal, toWorld(plane, cx, cy), radius));
        }
        return meshes;
    };
}
