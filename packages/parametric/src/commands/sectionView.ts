// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    ARROW_LENGTH,
    AsyncController,
    BoundingBox,
    CancelableCommand,
    Combobox,
    command,
    type I18nKeys,
    type IDocument,
    type IFace,
    type IView,
    property,
    type SectionPlane,
    ShapeTypes,
    VisualNode,
    XYZ,
} from "@chili3d/core";
import { AxisDragHandler, type DragPreview } from "./axisDragHandler";

const AXES: I18nKeys[] = ["section.axis.x", "section.axis.y", "section.axis.z"];
const NORMALS = [XYZ.unitX, XYZ.unitY, XYZ.unitZ];

/** The box around every shown part, or undefined in an empty document. */
function visibleBox(view: IView): BoundingBox | undefined {
    let box: BoundingBox | undefined;
    for (const node of view.document.modelManager.findNodes()) {
        if (!(node instanceof VisualNode) || !node.visible || !node.parentVisible) continue;
        const own = node.boundingBox();
        if (own !== undefined) box = BoundingBox.combine(box, own);
    }
    return box;
}

/** The section for an axis index, a position along it, and which half is cut away. */
export function sectionPlane(axis: number, position: number, flip: boolean): SectionPlane {
    const normal = NORMALS[axis] ?? XYZ.unitZ;
    return { origin: normal.multiply(position), normal: flip ? normal.multiply(-1) : normal };
}

/** What the cut's drag arrow needs from the command. */
export interface SectionDragHost {
    /** The line the position is measured along: position 0 lies at `origin`. */
    dragAxis(): { origin: XYZ; normal: XYZ };
    /** Where on the cut the arrow stands: the middle of the model, dropped onto the plane. */
    middle(): XYZ;
    /** The cut-away side, which the arrow points to. */
    flipped(): boolean;
    readonly position: number;
    setPosition(value: number): void;
}

/**
 * The arrow on the section view's cut: drag it, or click it and type a number, and the cut
 * slides through the model. The cut itself is the preview, so the handler draws nothing else.
 */
export class SectionDragHandler extends AxisDragHandler {
    private _hovered = false;

    constructor(
        document: IDocument,
        controller: AsyncController,
        readonly host: SectionDragHost,
    ) {
        super(document, controller);
        this.start();
    }

    protected override axis() {
        return this.host.dragAxis();
    }

    protected override arrowSegment() {
        const { origin, normal } = this.host.dragAxis();
        const middle = this.host.middle();
        const along = middle.sub(origin).dot(normal);
        const start = middle.add(normal.multiply(this.host.position - along));
        const dir = this.host.flipped() ? normal.multiply(-1) : normal;
        return { start, end: start.add(dir.multiply(this.arrowLength ?? ARROW_LENGTH)) };
    }

    /** A position along the axis is a length: the drag lands on round steps, as the others do. */
    protected override get roundsLength(): boolean {
        return true;
    }

    protected override currentValue(): number {
        return this.host.position;
    }

    protected override dragText(): string {
        return String(Number(this.currentValue().toFixed(2)));
    }

    protected override setCurrentValue(value: number): void {
        this.host.setPosition(value);
    }

    protected override get arrowHovered(): boolean {
        return this._hovered;
    }
    protected override set arrowHovered(value: boolean) {
        this._hovered = value;
    }

    protected override buildPreview(): DragPreview {
        return { meshes: [] };
    }

    protected override onHover(view: IView, event: PointerEvent): void {
        if (this.arrowLength === undefined) this.refreshArrow(view);
        this.setArrowHover(view, this.isOverArrow(view, event));
    }
}

/**
 * Section view, as in Shapr3D: the model on screen is cut by a plane so its inside shows — a
 * wall, a hole, a hollow part. Display only; nothing in the document changes. ✓ keeps the cut
 * while modelling goes on; running the command again (or ✗) takes it away. With a flat face
 * selected the cut runs parallel to that face, through the model's middle.
 */
@command({ key: "view.section", icon: "icon-section" })
export class SectionViewCommand extends CancelableCommand implements SectionDragHost {
    @property("section.axis", {
        combobox: Combobox.from(AXES),
        dependencies: [{ property: "showAxis", value: true }],
    })
    get axis(): I18nKeys {
        return this.getPrivateValue("axis", "section.axis.z");
    }
    set axis(value: I18nKeys) {
        this.setProperty("axis", value, () => {
            this.facePlane = undefined;
            this.position = this.centerAlong(this.axisIndex());
            this.drag?.refresh();
        });
    }

    @property("section.position")
    get position(): number {
        return this.getPrivateValue("position", 0);
    }
    set position(value: number) {
        this.setProperty("position", value, () => {
            this.apply();
            this.drag?.setValue(value);
        });
    }

    @property("section.flip")
    get flip(): boolean {
        return this.getPrivateValue("flip", false);
    }
    set flip(value: boolean) {
        this.setProperty("flip", value, () => {
            this.apply();
            this.drag?.refresh();
        });
    }

    /** The axis choice means nothing while the cut follows a picked face. */
    get showAxis(): boolean {
        return this.getPrivateValue("showAxis", true);
    }
    set showAxis(value: boolean) {
        this.setProperty("showAxis", value);
    }

    private view?: IView;
    private drag?: SectionDragHandler;
    /** The plane of the flat face selected when the command started: the cut runs parallel to it. */
    private facePlane?: SectionPlane;

    dragAxis(): { origin: XYZ; normal: XYZ } {
        const face = this.facePlane;
        return face ?? { origin: XYZ.zero, normal: NORMALS[this.axisIndex()] };
    }

    middle(): XYZ {
        const box = this.view === undefined ? undefined : visibleBox(this.view);
        return box === undefined ? this.dragAxis().origin : BoundingBox.center(box);
    }

    flipped(): boolean {
        return this.flip;
    }

    setPosition(value: number): void {
        this.position = value;
    }

    private axisIndex(): number {
        return Math.max(0, AXES.indexOf(this.axis));
    }

    private centerAlong(axis: number): number {
        const box = this.view === undefined ? undefined : visibleBox(this.view);
        if (box === undefined) return 0;
        const center = BoundingBox.center(box);
        return Number([center.x, center.y, center.z][axis].toFixed(2));
    }

    private apply(): void {
        const face = this.facePlane;
        const plane =
            face === undefined
                ? sectionPlane(this.axisIndex(), this.position, this.flip)
                : {
                      origin: face.origin.add(face.normal.multiply(this.position)),
                      normal: this.flip ? face.normal.multiply(-1) : face.normal,
                  };
        this.view?.setSection?.(plane);
    }

    /** The selected flat face's plane, in world space, or undefined. */
    private selectedFacePlane(): SectionPlane | undefined {
        const shapes = this.document.selection.getSelectedShapes?.() ?? [];
        if (shapes.length !== 1 || shapes[0].shape.shapeType !== ShapeTypes.face) return undefined;
        const world = shapes[0].shape.transformedMul(shapes[0].transform) as IFace;
        try {
            if (!world.surface().isPlanar()) return undefined;
            const [origin, normal] = world.normal(0, 0);
            return { origin, normal: normal.normalize() ?? normal };
        } finally {
            world.dispose();
        }
    }

    /** How far from the face plane the model's centre lies — where a cut parallel to it opens. */
    private centerFromFace(face: SectionPlane): number {
        const box = this.view === undefined ? undefined : visibleBox(this.view);
        if (box === undefined) return 0;
        return Number(BoundingBox.center(box).sub(face.origin).dot(face.normal).toFixed(2));
    }

    override async execute(application: Parameters<CancelableCommand["execute"]>[0]): Promise<void> {
        const view = application.activeView;
        // A second run takes the cut away again, without opening the panel.
        if (view?.section !== undefined) {
            view.setSection?.(undefined);
            return;
        }
        return super.execute(application);
    }

    protected async executeAsync(): Promise<void> {
        this.view = this.application.activeView;
        if (this.view?.setSection === undefined) return;
        this.facePlane = this.selectedFacePlane();
        this.showAxis = this.facePlane === undefined;
        // Through the setter, so the open panel shows the number too; it applies the cut.
        this.position =
            this.facePlane === undefined
                ? this.centerAlong(this.axisIndex())
                : this.centerFromFace(this.facePlane);
        this.apply();
        this.controller = new AsyncController();
        const drag = new SectionDragHandler(this.document, this.controller, this);
        this.drag = drag;
        try {
            await this.document.picker.pickAsync(drag, "section.drag", this.controller, "none", "draw");
        } finally {
            this.drag = undefined;
            drag.dispose();
        }
        const keep = this.controller.result?.status === "success";
        if (!keep) this.view.setSection(undefined);
    }
}
