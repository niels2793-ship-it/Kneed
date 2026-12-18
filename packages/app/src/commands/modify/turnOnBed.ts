// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    carrierOf,
    command,
    GetOrSelectNodeStep,
    type INode,
    type IStep,
    isConsumedTool,
    isReferenceGeometryNode,
    Matrix4,
    MultistepCommand,
    moveCarriedCopy,
    PubSub,
    Transaction,
    VisualNode,
    XYZ,
} from "@chili3d/core";
import { moveBy } from "./moveUtils";

function turnable(node: INode): node is VisualNode {
    return (
        node instanceof VisualNode &&
        !isReferenceGeometryNode(node) &&
        node.transformMode !== "none" &&
        !isConsumedTool(node)
    );
}

/** The middle of the parts' footprint, at the bed: the point a quarter turn on the bed goes about. */
export function footprintCentre(nodes: readonly VisualNode[]): XYZ | undefined {
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const node of nodes) {
        const box = node.boundingBox();
        if (!box) continue;
        [x0, x1] = [Math.min(x0, box.min.x), Math.max(x1, box.max.x)];
        [y0, y1] = [Math.min(y0, box.min.y), Math.max(y1, box.max.y)];
    }
    if (!Number.isFinite(x0)) return undefined;
    return new XYZ((x0 + x1) / 2, (y0 + y1) / 2, 0);
}

/**
 * A quarter turn on the bed, as the slicers offer: the picked parts turn together a quarter
 * round about the vertical through the middle of their footprint, staying where they stand.
 */
@command({
    key: "modify.turnOnBed",
    icon: "icon-rotate",
})
export class TurnOnBedCommand extends MultistepCommand {
    protected override getSteps(): IStep[] {
        return [new GetOrSelectNodeStep("prompt.select.models", { multiple: true })];
    }

    protected override executeMainTask() {
        const nodes = (this.stepDatas[0].nodes ?? []).filter(turnable);
        const centre = footprintCentre(nodes);
        if (centre === undefined) {
            PubSub.default.pub("showToast", "toast.select.noSelected");
            return;
        }
        const turn = Matrix4.fromAxisRad(centre, XYZ.unitZ, Math.PI / 2);
        Transaction.execute(this.document, "excute modify.turnOnBed", () => {
            for (const node of nodes) {
                if (carrierOf(node, nodes) !== undefined) moveCarriedCopy(node, turn);
                else moveBy(node, turn);
            }
            this.document.visual.update();
        });
    }
}
