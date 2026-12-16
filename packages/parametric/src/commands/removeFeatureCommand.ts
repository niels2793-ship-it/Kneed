// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    type AsyncController,
    addHotkeyRedirect,
    command,
    getCurrentApplication,
    type IDocument,
    Id,
    type IFace,
    type IStep,
    MultistepCommand,
    PubSub,
    ShapeTypes,
    type SnapResult,
    Transaction,
} from "@chili3d/core";
import type { RemoveFeatureFeatureData } from "../features/feature";
import { reportSilentIdLoss } from "../features/idDiagnostics";
import { captureProfileRef } from "../features/profileRef";
import { ParametricBodyNode } from "../parametricBodyNode";
import { SelectBodyFacesStep } from "./selectBodyFacesStep";

/**
 * Remove feature (Fusion's Delete Face with heal): delete picked faces of a parametric body
 * and let the kernel close the wound — the parametric counterpart of `modify.removeFeature`.
 * No new body: the removal rewrites the body it is applied to, exactly as a shell does, so
 * the command is `shellCommand.ts` stripped to its pick step — no parameters, no preview.
 */
@command({ key: "feature.removeFeature", icon: "icon-removeFeature" })
export class RemoveFeatureCommand extends MultistepCommand {
    protected override getSteps(): IStep[] {
        return [new SelectBodyFacesStep()];
    }

    protected override executeMainTask(): void {
        const body = this.stepDatas[0].nodes?.[0];
        const picked = this.stepDatas[0].shapes.filter((x) => x.shape.shapeType === ShapeTypes.face);
        if (!(body instanceof ParametricBodyNode) || picked.length === 0) {
            PubSub.default.pub("showToast", "error.default:{0}", "Select at least one face to remove");
            return;
        }

        const faces = picked.map((data) => {
            const faceId = body.faceIdAt(data.indexes[0]);
            if (faceId === undefined) {
                reportSilentIdLoss(body, "face", "a removed face has no tracked id");
            }
            return captureProfileRef(data.shape as unknown as IFace, faceId, body.faceIdIsShared(faceId));
        });
        Transaction.execute(this.document, "excute feature.removeFeature", () => {
            body.setFeaturesEmitShapeChanged([...body.features, this.feature(faces)]);
            this.document.visual.update();
        });
    }

    private feature(faces: RemoveFeatureFeatureData["faces"]): RemoveFeatureFeatureData {
        return { id: Id.generate(), type: "removeFeature", faces };
    }
}

/** Takes the faces already clicked through to at once; with none it asks like the base step. */
class DeleteFacesStep extends SelectBodyFacesStep {
    override async execute(
        document: IDocument,
        controller: AsyncController,
    ): Promise<SnapResult | undefined> {
        const picked = this.preselectedFaces(document);
        if (picked.length === 0) return super.execute(document, controller);
        // settled here, as a finished pick would: the command reads the controller's status
        controller.success();
        return this.oneBody(document.application.activeView!, picked);
    }
}

/**
 * Shapr3D's Delete on a face: the face goes and the body heals around it — a hole's wall, a
 * round, a boss. What the kernel cannot heal is taken back with a plain message instead of
 * leaving a failed feature in the list.
 */
@command({ key: "feature.deleteFaces", icon: "icon-delete" })
export class DeleteFacesCommand extends RemoveFeatureCommand {
    protected override getSteps(): IStep[] {
        return [new DeleteFacesStep()];
    }

    protected override executeMainTask(): void {
        const body = this.stepDatas[0].nodes?.[0];
        try {
            Transaction.execute(this.document, "excute feature.deleteFaces", () => {
                super.executeMainTask();
                const last = body instanceof ParametricBodyNode ? body.featureItems().at(-1) : undefined;
                if (last?.error !== undefined) throw new HealFailed();
            });
        } catch (e) {
            if (!(e instanceof HealFailed)) throw e;
            this.document.visual.update();
            PubSub.default.pub("showToast", "deleteFaces.failed");
        }
    }
}

class HealFailed extends Error {}

/** Delete with faces clicked through to on a parametric body removes those faces, not the body. */
addHotkeyRedirect((command) => {
    if (command !== "modify.deleteNode") return undefined;
    const selection = activeSelection();
    if (selection === undefined || selection.getSelectedNodes().length > 0) return undefined;
    const shapes = selection.getSelectedShapes();
    const faces =
        shapes.length > 0 &&
        shapes.every(
            (x) => x.shape.shapeType === ShapeTypes.face && x.owner.node instanceof ParametricBodyNode,
        );
    return faces ? "feature.deleteFaces" : undefined;
});

function activeSelection() {
    try {
        return getCurrentApplication().activeView?.document.selection;
    } catch {
        return undefined; // no application yet (a key before start-up, a test)
    }
}
