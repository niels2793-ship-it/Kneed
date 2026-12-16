// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    command,
    EditableShapeNode,
    GetOrSelectShapeStep,
    I18n,
    Id,
    type IFace,
    type IShape,
    type IStep,
    METRIC_SIZES,
    type MetricSize,
    MultistepCommand,
    nearestMetric,
    PubSub,
    ShapeNode,
    ShapeTypes,
    type ThreadSeat,
    Transaction,
    threadCutTool,
    threadSeat,
    type VisualNode,
} from "@chili3d/core";
import { captureBooleanToolFeatureCounts } from "../features/boolean";
import { ParametricBodyNode } from "../parametricBodyNode";

/**
 * Thread: pick a round face — a hole or a pin — and the thread is cut into it. The size defaults
 * to the nearest metric one; a hole gets the bolt's thread grown by the print clearance. On a
 * parametric body it lands as a cut feature (the thread a hidden tool child, like any boolean);
 * on a plain shape the shape itself is cut.
 */
@command({ key: "feature.thread", icon: "icon-helix" })
export class ThreadCommand extends MultistepCommand {
    protected override getSteps(): IStep[] {
        return [new GetOrSelectShapeStep(ShapeTypes.face, "prompt.select.faces")];
    }

    protected override executeMainTask() {
        const picked = this.stepDatas[0].shapes[0];
        const node = picked?.owner.node;
        const face = this.transformdFirstShape(this.stepDatas[0]) as IFace;
        const seat = threadSeat(face);
        if (!seat || !(node instanceof ShapeNode)) {
            PubSub.default.pub("showToast", "thread.notRound");
            return;
        }
        this.ask(node, seat);
    }

    private ask(node: ShapeNode, seat: ThreadSeat) {
        const preset = nearestMetric(seat);
        const size = window.document.createElement("select");
        for (const m of METRIC_SIZES) {
            const choice = window.document.createElement("option");
            choice.value = m.size;
            choice.textContent = m.size;
            choice.selected = m === preset;
            size.append(choice);
        }
        const content = window.document.createElement("div");
        content.style.cssText = "display: flex; flex-direction: column; gap: 10px;";
        const what = window.document.createElement("span");
        what.textContent = I18n.translate(seat.inside ? "thread.hole" : "thread.pin").replace(
            "{0}",
            (seat.radius * 2).toFixed(1),
        );
        content.append(what, size);
        PubSub.default.pub("showDialog", "command.feature.thread", content, () => {
            const metric = METRIC_SIZES.find((m) => m.size === size.value) ?? preset;
            PubSub.default.pub("showToast", "bolt.busy");
            setTimeout(() => this.cut(node, seat, metric), 50);
        });
    }

    private cut(node: ShapeNode, seat: ThreadSeat, metric: MetricSize) {
        const tool = threadCutTool(shapeFactory, seat, metric);
        if (!tool.isOk) {
            PubSub.default.pub("showToast", "error.default:{0}", tool.error);
            return;
        }
        const document = node.document;
        Transaction.execute(document, "excute feature.thread", () => {
            if (node instanceof ParametricBodyNode) cutBody(node, tool.value, metric);
            else cutShape(node, tool.value);
            document.visual.update();
        });
    }
}

function cutBody(body: ParametricBodyNode, tool: IShape, metric: MetricSize) {
    const document = body.document;
    const toolNode = new EditableShapeNode({ document, name: `${metric.size}`, shape: tool });
    document.modelManager.addNode(toolNode);
    const counts = captureBooleanToolFeatureCounts([toolNode]);
    if (!counts.isOk) throw new Error(counts.error);
    body.setFeaturesEmitShapeChanged([
        ...body.features,
        {
            id: Id.generate(),
            type: "boolean",
            operation: "cut",
            toolIds: [toolNode.id],
            toolFeatureCounts: counts.value,
            consumeTools: true,
        },
    ]);
}

function cutShape(node: ShapeNode, tool: IShape) {
    if (!node.shape.isOk) return;
    const local = tool.transformedMul((node as unknown as VisualNode).worldTransform().invert()!);
    const cut = shapeFactory.booleanCut([node.shape.value], [local]);
    if (!cut.isOk) throw new Error(cut.error);
    if (node instanceof EditableShapeNode) node.shape = cut;
    else {
        const replacement = new EditableShapeNode({
            document: node.document,
            name: node.name,
            shape: cut.value,
        });
        replacement.transform = node.transform;
        node.parent?.add(replacement);
        node.parent?.remove(node);
    }
}
