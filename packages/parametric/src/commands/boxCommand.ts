// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    command,
    I18n,
    type I18nKeys,
    type IApplication,
    type ICommand,
    type IDocument,
    PubSub,
    Transaction,
} from "@chili3d/core";
import { type BoxOptions, boxProblem, boxProgram } from "../program/boxProgram";
import { runParametricProgram } from "../program/parametricProgram";

const DEFAULTS: Required<BoxOptions> = {
    length: 60,
    width: 40,
    height: 30,
    wall: 2,
    lid: true,
    corner: 3,
    cellsX: 1,
    cellsY: 1,
};
const FIELDS: { key: Exclude<keyof BoxOptions, "lid">; label: I18nKeys }[] = [
    { key: "length", label: "box.length" },
    { key: "width", label: "box.width" },
    { key: "height", label: "box.height" },
    { key: "wall", label: "box.wall" },
    { key: "corner", label: "box.corner" },
    { key: "cellsX", label: "box.cellsX" },
    { key: "cellsY", label: "box.cellsY" },
];

function row(text: string, field: HTMLElement): HTMLElement {
    const line = document.createElement("label");
    // the rows melt into the dialog's two-column grid, so every field lines up
    line.style.display = "contents";
    const caption = document.createElement("span");
    caption.textContent = text;
    line.append(caption, field);
    return line;
}

function numberField(value: number): HTMLInputElement {
    const field = document.createElement("input");
    field.value = String(value);
    field.style.width = "80px";
    field.onkeydown = (e) => e.stopPropagation();
    return field;
}

const readNumber = (field: HTMLInputElement) => Number(field.value.replace(",", ".").trim());

/** Box: a dialog for the outside size, the wall and a lid, then a parametric box (and lid) on the bed. */
@command({
    key: "create.printBox",
    icon: "icon-printBox",
    // the home screen starts it with no document open; it then opens one first
    isApplicationCommand: true,
})
export class PrintBoxCommand implements ICommand {
    async execute(app: IApplication): Promise<void> {
        const document =
            app.activeView?.document ?? (await app.newDocument(I18n.translate("command.create.printBox")));
        const fields = FIELDS.map(({ key }) => numberField(DEFAULTS[key]));
        const lid = window.document.createElement("input");
        lid.type = "checkbox";
        lid.checked = DEFAULTS.lid;
        const content = window.document.createElement("div");
        content.style.cssText =
            "display: grid; grid-template-columns: auto auto; justify-content: start; justify-items: start; align-items: center; gap: 10px 16px;";
        content.append(
            ...FIELDS.map(({ label }, i) => row(I18n.translate(label), fields[i])),
            row(I18n.translate("box.lid"), lid),
        );
        PubSub.default.pub("showDialog", "command.create.printBox", content, () => {
            const options: BoxOptions = {
                length: readNumber(fields[0]),
                width: readNumber(fields[1]),
                height: readNumber(fields[2]),
                wall: readNumber(fields[3]),
                lid: lid.checked,
                corner: readNumber(fields[4]),
                cellsX: readNumber(fields[5]),
                cellsY: readNumber(fields[6]),
            };
            const problem = boxProblem(options);
            if (problem !== undefined) {
                const message =
                    { wall: "box.tooThick", corner: "box.cornerTooBig", cells: "box.cellsBad" }[problem] ??
                    "box.invalid";
                PubSub.default.pub("showToast", message as I18nKeys);
                return;
            }
            build(document, options);
        });
        setTimeout(() => fields[0].select(), 0);
    }
}

function build(document: IDocument, options: BoxOptions) {
    try {
        Transaction.execute(document, "excute create.printBox", () => {
            runParametricProgram(document, boxProgram(options));
            document.visual.update();
        });
    } catch (error) {
        PubSub.default.pub("showToast", "error.default:{0}", String(error));
    }
}
