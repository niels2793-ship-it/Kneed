// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    AsyncController,
    BoundingBox,
    CancelableCommand,
    Combobox,
    command,
    type I18nKeys,
    type IView,
    PubSub,
    property,
    type SectionPlane,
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
 * while modelling goes on; running the command again (or ✗) takes it away.
 */
@command({ key: "view.section", icon: "icon-section" })
export class SectionViewCommand extends CancelableCommand {
    @property("section.axis", { combobox: Combobox.from(AXES) })
    get axis(): I18nKeys {
        return this.getPrivateValue("axis", "section.axis.z");
    }
    set axis(value: I18nKeys) {
        this.setProperty("axis", value, () => {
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

    private view?: IView;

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
        this.view?.setSection?.(sectionPlane(this.axisIndex(), this.position, this.flip));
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
        // Through the setter, so the open panel shows the number too; it applies the cut.
        this.position = this.centerAlong(this.axisIndex());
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
