// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    boltAndNut,
    command,
    EditableShapeNode,
    I18n,
    type IApplication,
    type ICommand,
    type IDocument,
    type IShape,
    METRIC_SIZES,
    type MetricSize,
    PubSub,
    pitchesOf,
    projectThreadMemory,
    readEverywhereThreads,
    rememberedThread,
    rememberThread,
    type ThreadChoice,
    Transaction,
} from "@chili3d/core";
import { div, input, label, option, select } from "@chili3d/element";

/** Shortest and longest bolt the dialog takes, in mm. */
export const BOLT_LENGTH = { min: 4, max: 200 };

function row(text: string, field: HTMLElement) {
    return div({ style: { display: "contents" } }, label({ textContent: text }), field);
}

/** Bolt and nut: a printable hex bolt with a real thread, and/or the nut that runs on it. */
@command({
    key: "create.boltNut",
    icon: "icon-bolt",
    isApplicationCommand: true,
})
export class BoltNutCommand implements ICommand {
    async execute(app: IApplication): Promise<void> {
        const size = select(
            { onkeydown: (e) => e.stopPropagation() },
            ...METRIC_SIZES.map((m) =>
                option({ value: m.size, textContent: m.size, selected: m.size === "M8" }),
            ),
        );
        const project = app.activeView ? projectThreadMemory(app.activeView.document) : {};
        const everywhere = readEverywhereThreads();
        const pitch = select({ onkeydown: (e) => e.stopPropagation() });
        const leftHand = input({ type: "checkbox" });
        const fillPitches = () => {
            const m = METRIC_SIZES.find((s) => s.size === size.value) ?? METRIC_SIZES[0];
            const start = rememberedThread(m, project, everywhere).pitch;
            pitch.replaceChildren(
                ...pitchesOf(m).map((p) =>
                    option({
                        value: String(p),
                        textContent: `${String(p).replace(".", ",")} mm`,
                    }),
                ),
            );
            pitch.value = String(start);
        };
        size.addEventListener("change", fillPitches);
        fillPitches();
        const length = input({
            value: "20",
            style: { width: "80px" },
            onkeydown: (e) => e.stopPropagation(),
        });
        const withBolt = input({ type: "checkbox", checked: true });
        const withNut = input({ type: "checkbox", checked: true });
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
            row(I18n.translate("bolt.size"), size),
            row(I18n.translate("thread.pitch"), pitch),
            row(I18n.translate("bolt.length"), length),
            row(I18n.translate("bolt.bolt"), withBolt),
            row(I18n.translate("bolt.nut"), withNut),
            row(I18n.translate("thread.leftHand"), leftHand),
            label({
                textContent: I18n.translate("bolt.hint"),
                style: {
                    opacity: "0.7",
                    fontSize: "12px",
                    gridColumn: "1 / -1",
                    contain: "inline-size",
                    justifySelf: "stretch",
                },
            }),
        );
        PubSub.default.pub("showDialog", "command.create.boltNut", content, async () => {
            const metric = METRIC_SIZES.find((m) => m.size === size.value);
            const mm = Number(length.value.replace(",", "."));
            if (!metric || !Number.isFinite(mm) || mm < BOLT_LENGTH.min || mm > BOLT_LENGTH.max) {
                PubSub.default.pub("showToast", "bolt.invalid");
                return;
            }
            if (!withBolt.checked && !withNut.checked) return;
            const document =
                app.activeView?.document ?? (await app.newDocument(I18n.translate("command.create.boltNut")));
            PubSub.default.pub("showToast", "bolt.busy");
            // let the toast paint before the kernel blocks for a few seconds
            const choice: ThreadChoice = {
                metric,
                pitch: Number(pitch.value) || metric.pitch,
                clearance: rememberedThread(metric, project, everywhere).clearance,
                leftHand: leftHand.checked,
            };
            setTimeout(() => build(document, choice, mm, withBolt.checked, withNut.checked), 50);
        });
    }
}

function build(
    document: IDocument,
    choice: ThreadChoice,
    length: number,
    withBolt: boolean,
    withNut: boolean,
) {
    const metric: MetricSize = { ...choice.metric, pitch: choice.pitch };
    const built = boltAndNut(shapeFactory, metric, length, {
        bolt: withBolt,
        nut: withNut,
        clearance: choice.clearance,
        leftHand: choice.leftHand,
    });
    if (!built.isOk) {
        PubSub.default.pub("showToast", "error.default:{0}", built.error);
        return;
    }
    Transaction.execute(document, "excute create.boltNut", () => {
        const add = (name: string, shape: IShape | undefined) => {
            if (shape) document.modelManager.addNode(new EditableShapeNode({ document, name, shape }));
        };
        add(`${I18n.translate("bolt.bolt")} ${metric.size}×${length}`, built.value.bolt);
        add(`${I18n.translate("bolt.nut")} ${metric.size}`, built.value.nut);
        rememberThread(document, choice);
        document.visual.update();
    });
}
