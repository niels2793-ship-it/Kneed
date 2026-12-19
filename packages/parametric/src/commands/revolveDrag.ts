// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    ARROW_COLOR,
    ARROW_HOVER_COLOR,
    ARROW_LENGTH,
    type AsyncController,
    BoundingBox,
    type I18nKeys,
    type IDocument,
    type IFace,
    type IStep,
    type IView,
    type Line,
    MathUtils,
    Precision,
    type ShapeMeshData,
    type SnapResult,
    turnArrowMeshes,
    type XYZ,
} from "@chili3d/core";
import { AxisDragHandler, type DragPreview } from "./axisDragHandler";

/** Where the angle handle sits: on the profile, pointing the way the profile turns. */
/** The turn handle never curls further round than this (radians), however small the radius. */
const MAX_TURN_ARROW = (3 * Math.PI) / 4;

export interface RevolveLever {
    readonly anchor: XYZ;
    readonly tangent: XYZ;
    readonly radius: number;
    /** The direction of the axis the profile turns about; with it the handle is drawn as a turn. */
    readonly axis?: XYZ;
}

/**
 * The lever for a revolve: the centre of the profile face farthest from the axis, the
 * direction that centre moves when the angle grows (axis × radial), and its distance to the
 * axis — the radius that turns pointer travel into an angle.
 */
export function revolveLever(faces: readonly IFace[], axis: Line): RevolveLever | undefined {
    let best: RevolveLever | undefined;
    for (const face of faces) {
        const anchor = BoundingBox.center(face.boundingBox());
        const foot = axis.nearestToPoint(anchor);
        const radius = anchor.distanceTo(foot);
        if (radius < Precision.Float || (best !== undefined && radius <= best.radius)) continue;
        const tangent = axis.direction.cross(anchor.sub(foot)).normalize();
        if (tangent !== undefined) best = { anchor, tangent, radius, axis: axis.direction };
    }
    return best;
}

/** Pointer travel along the tangent, as degrees of turn at the lever's radius, kept within a full turn. */
export function travelToAngle(travel: number, radius: number): number {
    const angle = MathUtils.radToDeg(travel / radius);
    return Math.max(-360, Math.min(360, angle));
}

export interface RevolveDragData {
    readonly lever: RevolveLever;
    /** The command's current angle, so the arrow starts in sync with its input. */
    readonly angle: number;
    buildPreview(angle: number): DragPreview;
    onAngle(angle: number): void;
}

/**
 * The revolve's last step: the profile turned live while an arrow on it is dragged, or a
 * number typed and Enter pressed — the same gesture an extrude's depth takes.
 */
export class RevolveDragStep implements IStep {
    constructor(
        readonly tip: I18nKeys,
        private readonly handleStepData: () => RevolveDragData | undefined,
        private readonly ready: () => boolean = () => true,
    ) {}

    async execute(document: IDocument, controller: AsyncController): Promise<SnapResult | undefined> {
        const view = document.application.activeView;
        // Nothing to turn (an earlier step was left empty): the command ends without a feature.
        if (view === undefined || !this.ready()) return undefined;
        const data = this.handleStepData();
        if (data === undefined) {
            // No lever (a profile on the axis): the panel's angle stands, as before.
            controller.success();
            return { view, shapes: [], type: "input" };
        }
        const handler = new RevolveDragHandler(document, controller, data);
        try {
            await document.picker.pickAsync(handler, this.tip, controller, "none", "draw");
        } finally {
            handler.dispose();
        }
        if (controller.result?.status !== "success") return undefined;
        return { view: handler.commitView ?? view, shapes: [], type: "input" };
    }
}

export class RevolveDragHandler extends AxisDragHandler {
    private _angle: number;
    private _arrowHovered = false;

    constructor(
        document: IDocument,
        controller: AsyncController,
        readonly data: RevolveDragData,
    ) {
        super(document, controller);
        this._angle = data.angle;
        this.start();
    }

    protected override axis(): { origin: XYZ; normal: XYZ } {
        return { origin: this.data.lever.anchor, normal: this.data.lever.tangent };
    }

    protected override arrowSegment(): { start: XYZ; end: XYZ } {
        const { anchor, tangent } = this.data.lever;
        const dir = this._angle < -Precision.Float ? tangent.multiply(-1) : tangent;
        return { start: anchor, end: anchor.add(dir.multiply(this.arrowLength ?? ARROW_LENGTH)) };
    }

    /** A turn is drawn as a turn: an arc about the axis from the lever, its head the way the drag goes. */
    protected override buildArrowMeshes(): ShapeMeshData[] {
        const { anchor, tangent, radius, axis } = this.data.lever;
        const ref = axis === undefined ? undefined : tangent.cross(axis).normalize();
        if (axis === undefined || ref === undefined) return super.buildArrowMeshes();
        const size = this.handleLength;
        const sign = this._angle < -Precision.Float ? -1 : 1;
        return turnArrowMeshes({
            center: anchor.sub(ref.multiply(radius)),
            axis,
            ref,
            radius,
            from: 0,
            to: sign * Math.min(size / radius, MAX_TURN_ARROW),
            size,
            color: this.arrowHovered ? ARROW_HOVER_COLOR : ARROW_COLOR,
            heads: "end",
        });
    }

    protected override projectValue(view: IView, event: PointerEvent): number {
        return travelToAngle(super.projectValue(view, event), this.data.lever.radius);
    }

    protected override currentValue(): number {
        return this._angle;
    }

    protected override setCurrentValue(value: number): void {
        this._angle = Math.max(-360, Math.min(360, value));
        this.data.onAngle(this._angle);
    }

    protected override dragText(): string {
        return `${Number(this._angle.toFixed(1))}°`;
    }

    protected override get arrowHovered(): boolean {
        return this._arrowHovered;
    }
    protected override set arrowHovered(value: boolean) {
        this._arrowHovered = value;
    }

    protected override onHover(view: IView, event: PointerEvent): void {
        if (this.arrowLength === undefined) this.refreshArrow(view);
        this.setArrowHover(view, this.isOverArrow(view, event));
    }

    protected override canConfirm(): boolean {
        return Math.abs(this._angle) >= Precision.Float;
    }

    protected override buildPreview(): DragPreview {
        return this.data.buildPreview(this._angle);
    }
}
