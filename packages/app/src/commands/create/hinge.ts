// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    command,
    EditableShapeNode,
    type HingeOptions,
    hinge,
    I18n,
    type IApplication,
    type ICommand,
    type IDocument,
    PubSub,
    Transaction,
} from "@chili3d/core";
import { div, input, label } from "@chili3d/element";

const FIELDS = [
    ["width", "hinge.width", "40"],
    ["leaf", "hinge.leaf", "20"],
    ["thickness", "hinge.thickness", "3"],
    ["knuckles", "hinge.knuckles", "5"],
] as const;

/** Hinge: a print-in-place hinge, both leaves and the pin printed in one go, flat on the bed. */
@command({
    key: "create.hinge",
    icon: "icon-hinge",
    isApplicationCommand: true,
})
export class HingeCommand implements ICommand {
    async execute(app: IApplication): Promise<void> {
        const inputs = FIELDS.map(([, , value]) =>
            input({ value, style: { width: "80px" }, onkeydown: (e) => e.stopPropagation() }),
        );
        const content = div(
            {
                style: {
                    display: "grid",
                    gridTemplateColumns: "auto auto",
                    justifyContent: "start",
                    justifyItems: "start",
                    alignItems: "center",
                    gap: "10px 16px",
                },
            },
            ...FIELDS.map(([, key], i) =>
                div(
                    { style: { display: "contents" } },
                    label({ textContent: I18n.translate(key) }),
                    inputs[i],
                ),
            ),
            label({
                textContent: I18n.translate("hinge.hint"),
                style: {
                    opacity: "0.7",
                    fontSize: "12px",
                    gridColumn: "1 / -1",
                    contain: "inline-size",
                    justifySelf: "stretch",
                },
            }),
        );
        PubSub.default.pub("showDialog", "command.create.hinge", content, async () => {
            const values = inputs.map((field) => Number(field.value.trim().replace(",", ".")));
            const options: HingeOptions = {
                width: values[0],
                leaf: values[1],
                thickness: values[2],
                knuckles: values[3],
            };
            const document =
                app.activeView?.document ?? (await app.newDocument(I18n.translate("command.create.hinge")));
            PubSub.default.pub("showToast", "bolt.busy");
            setTimeout(() => build(document, options), 50);
        });
    }
}

function build(document: IDocument, options: HingeOptions) {
    const built = hinge(shapeFactory, options);
    if (!built.isOk) {
        const known = ["positive", "thickness", "knuckles", "narrow"].includes(built.error);
        if (known)
            PubSub.default.pub("showToast", `hinge.problem.${built.error}` as "hinge.problem.positive");
        else PubSub.default.pub("showToast", "error.default:{0}", built.error);
        return;
    }
    Transaction.execute(document, "excute create.hinge", () => {
        const name = I18n.translate("command.create.hinge");
        document.modelManager.addNode(
            new EditableShapeNode({ document, name: `${name} A`, shape: built.value.a }),
        );
        document.modelManager.addNode(
            new EditableShapeNode({ document, name: `${name} B`, shape: built.value.b }),
        );
        document.visual.update();
    });
}
