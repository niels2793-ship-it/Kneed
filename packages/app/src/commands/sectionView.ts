// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    AsyncController,
    BoundingBox,
    CancelableCommand,
    Combobox,
    command,
    type I18nKeys,
    type IFace,
    type IView,
    PubSub,
    property,
    type SectionPlane,
    ShapeTypes,
    VisualNode,
    XYZ,
} from "@chili3d/core";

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

/**
 * Section view, as in Shapr3D: the model on screen is cut by a plane so its inside shows — a
 * wall, a hole, a hollow part. Display only; nothing in the document changes. ✓ keeps the cut
 * while modelling goes on; running the command again (or ✗) takes it away. With a flat face
 * selected the cut runs parallel to that face, through the model's middle.
 */
@command({ key: "view.section", icon: "icon-section" })
export class SectionViewCommand extends CancelableCommand {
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
        });
    }

    @property("section.position")
    get position(): number {
        return this.getPrivateValue("position", 0);
    }
    set position(value: number) {
        this.setProperty("position", value, () => this.apply());
    }

    @property("section.flip")
    get flip(): boolean {
        return this.getPrivateValue("flip", false);
    }
    set flip(value: boolean) {
        this.setProperty("flip", value, () => this.apply());
    }

    /** The axis choice means nothing while the cut follows a picked face. */
    get showAxis(): boolean {
        return this.getPrivateValue("showAxis", true);
    }
    set showAxis(value: boolean) {
        this.setProperty("showAxis", value);
    }

    private view?: IView;
    /** The plane of the flat face selected when the command started: the cut runs parallel to it. */
    private facePlane?: SectionPlane;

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
        const controller = this.controller;
        const done = new Promise<boolean>((resolve) => {
            controller.onCompleted(() => resolve(true));
            controller.onCancelled(() => resolve(false));
        });
        PubSub.default.pub("showConfirmControl", controller);
        const keep = await done;
        PubSub.default.pub("clearSelectionControl");
        if (!keep) this.view.setSection(undefined);
    }
}
