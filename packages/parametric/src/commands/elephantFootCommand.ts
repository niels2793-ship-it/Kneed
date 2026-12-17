// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    command,
    EditableShapeNode,
    GetOrSelectNodeStep,
    I18n,
    Id,
    type IEdge,
    type IShape,
    type IStep,
    type Matrix4,
    MultistepCommand,
    PubSub,
    ShapeNode,
    ShapeTypes,
    Transaction,
    VisualNode,
    type XYZ,
} from "@chili3d/core";
import { captureEdgeRef } from "../features/edgeRef";
import { ParametricBodyNode } from "../parametricBodyNode";

/** The default bevel: enough to hide a K2's first-layer squish, small enough not to show. */
export const ELEPHANT_FOOT_DEFAULT = 0.5;
const ON_BED = 1e-3;
const SAMPLES = 8;

/** Points along an edge, ends included: enough to tell a rim on the bed from one that rises. */
function samples(edge: IEdge): XYZ[] {
    const first = edge.firstParameter();
    const step = (edge.lastParameter() - first) / SAMPLES;
    return Array.from({ length: SAMPLES + 1 }, (_, i) => edge.pointAt(first + i * step));
}

/**
 * The indexes (in `findSubShapes(edge)` order) of the edges that lie on the part's lowest plane
 * in world space: the rim that touches the print bed.
 */
export function bottomEdgeIndexes(shape: IShape, world: Matrix4): number[] {
    const edges = shape.findSubShapes(ShapeTypes.edge) as IEdge[];
    const heights = edges.map((edge) => samples(edge).map((point) => world.ofPoint(point).z));
    const bed = Math.min(...heights.flat());
    return heights.flatMap((zs, i) => (Math.max(...zs) - bed < ON_BED ? [i] : []));
}

/** "0,5" or "0.5" → 0.5; anything else, or a size outside (0, 5] mm, is refused. */
export function elephantFootSize(text: string): number | undefined {
    const value = Number(text.trim().replace(",", "."));
    return Number.isFinite(value) && value > 0 && value <= 5 ? value : undefined;
}

/**
 * Elephant foot: the first layers of a print squash out a little. A small bevel round the bottom
 * rim takes that bulge back, so the part keeps its size and still sits flat. On a parametric body
 * it lands as an ordinary chamfer feature; a plain shape is bevelled itself.
 */
@command({ key: "feature.elephantFoot", icon: "icon-elephantFoot" })
export class ElephantFootCommand extends MultistepCommand {
    protected override getSteps(): IStep[] {
        return [new GetOrSelectNodeStep("prompt.select.models", { multiple: true })];
    }

    protected override executeMainTask() {
        const nodes = (this.stepDatas[0].nodes ?? []).filter(
            (node): node is ShapeNode => node instanceof ShapeNode && node.shape.isOk,
        );
        if (nodes.length === 0) {
            PubSub.default.pub("showToast", "toast.select.noSelected");
            return;
        }
        const size = window.document.createElement("input");
        size.value = String(ELEPHANT_FOOT_DEFAULT);
        size.style.width = "70px";
        size.onkeydown = (e) => e.stopPropagation();
        const what = window.document.createElement("span");
        what.textContent = I18n.translate("elephantFoot.size");
        const content = window.document.createElement("div");
        content.style.cssText = "display: flex; align-items: center; gap: 8px;";
        content.append(what, size);
        PubSub.default.pub("showDialog", "command.feature.elephantFoot", content, () => {
            const distance = elephantFootSize(size.value);
            if (distance === undefined) {
                PubSub.default.pub("showToast", "elephantFoot.invalid");
                return;
            }
            this.bevel(nodes, distance);
        });
    }

    private bevel(nodes: ShapeNode[], distance: number) {
        const failed: string[] = [];
        Transaction.execute(this.document, "excute feature.elephantFoot", () => {
            for (const node of nodes) {
                if (!bevelNode(node, distance)) failed.push(node.name);
            }
            this.document.visual.update();
        });
        if (failed.length > 0) PubSub.default.pub("showToast", "elephantFoot.failed:{0}", failed.join(", "));
    }
}

function bevelNode(node: ShapeNode, distance: number): boolean {
    const shape = node.shape.value;
    const world = node instanceof VisualNode ? node.worldTransform() : shape.matrix;
    const indexes = bottomEdgeIndexes(shape, world);
    if (indexes.length === 0) return false;
    if (node instanceof ParametricBodyNode) {
        const edges = shape.findSubShapes(ShapeTypes.edge) as IEdge[];
        const refs = indexes.map((i) => {
            const id = node.edgeIdAt(i);
            return captureEdgeRef(edges[i], id, node.edgeIdIsShared(id));
        });
        node.setFeaturesEmitShapeChanged([
            ...node.features,
            { id: Id.generate(), type: "chamfer", distance, edges: refs },
        ]);
        return node.shape.isOk;
    }
    const bevelled = shapeFactory.chamfer(shape, indexes, distance);
    if (!bevelled.isOk) return false;
    if (node instanceof EditableShapeNode) node.shape = bevelled;
    else return false;
    return true;
}
