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
    MultistepCommand,
    PubSub,
    rememberThread,
    ShapeNode,
    ShapeTypes,
    type ThreadChoice,
    type ThreadSeat,
    Transaction,
    threadCutTool,
    threadPlug,
    threadSeat,
    type VisualNode,
} from "@chili3d/core";
import { threadDialog } from "./threadDialog";
import { applyTools } from "./toolBoolean";

/**
 * Thread: pick a round face — a hole or a pin — and the thread is cut into it. The size defaults
 * to the one the face was drawn for (an 8 mm hole is M8), the pitch to what the project last used
 * for that size; a hole is filled first and gets the bolt's thread grown by the clearance. On a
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
        const dialog = threadDialog(seat, node.document);
        PubSub.default.pub("showDialog", "command.feature.thread", dialog.content, () => {
            const choice = dialog.read();
            if (typeof choice === "string") {
                PubSub.default.pub("showToast", choice);
                return;
            }
            PubSub.default.pub("showToast", "bolt.busy");
            setTimeout(() => this.cut(node, seat, choice), 50);
        });
    }

    private cut(node: ShapeNode, seat: ThreadSeat, choice: ThreadChoice) {
        const plug = threadPlug(shapeFactory, seat);
        const tool = threadCutTool(shapeFactory, seat, choice);
        if (!tool.isOk || !plug.isOk) {
            PubSub.default.pub("showToast", "error.default:{0}", tool.isOk ? plug.error : tool.error);
            return;
        }
        const document = node.document;
        Transaction.execute(document, "excute feature.thread", () => {
            const name = threadName(choice);
            applyTools(node, [
                ...(plug.value
                    ? [
                          {
                              tool: plug.value,
                              name: `${name} ${I18n.translate("thread.plug")}`,
                              operation: "fuse" as const,
                          },
                      ]
                    : []),
                { tool: tool.value, name, operation: "cut" },
            ]);
            rememberThread(document, choice);
            document.visual.update();
        });
    }
}

/** "M8", "M8×1", "M8 links": the size, the pitch when it is not the coarse one, the hand. */
export function threadName(choice: ThreadChoice): string {
    const pitch = choice.pitch === choice.metric.pitch ? "" : `×${choice.pitch}`;
    const hand = choice.leftHand ? ` ${I18n.translate("thread.left")}` : "";
    return `${choice.metric.size}${pitch}${hand}`;
}
