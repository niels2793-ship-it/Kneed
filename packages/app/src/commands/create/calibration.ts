// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    type Calibration,
    command,
    EditableShapeNode,
    type FontOutline,
    formatTemperatureSteps,
    I18n,
    type IApplication,
    type ICommand,
    type IDocument,
    loadBundledFont,
    overhangTest,
    PubSub,
    type Result,
    TEMPERATURE_STEPS_KEY,
    TOWER_RANGES,
    Transaction,
    temperatureTower,
    toleranceTest,
    towerTemperatures,
} from "@chili3d/core";
import { div, label, option, select } from "@chili3d/element";

/** The calibration prints the dialog offers. */
export const CALIBRATION_TESTS = ["tower", "tolerance", "overhang"] as const;
export type CalibrationTest = (typeof CALIBRATION_TESTS)[number];

/** Builds the chosen test; the font only engraves the labels, so a missing font still gives a print. */
export function buildCalibration(
    test: CalibrationTest,
    material: string,
    font?: FontOutline,
): Result<Calibration> {
    if (test === "tolerance") return toleranceTest(shapeFactory, font);
    if (test === "overhang") return overhangTest(shapeFactory, font);
    const [hot, cold] = TOWER_RANGES[material] ?? TOWER_RANGES["PLA"];
    return temperatureTower(shapeFactory, towerTemperatures(hot, cold), font);
}

/** Puts the parts in the document; a tower carries its temperatures for the slicer. */
export function placeCalibration(document: IDocument, built: Calibration) {
    Transaction.execute(document, "excute create.calibration", () => {
        const steps = built.temperatureSteps && formatTemperatureSteps(built.temperatureSteps);
        for (const part of built.parts) {
            const node = new EditableShapeNode({ document, name: part.name, shape: part.shape });
            // the steps travel with the tower: delete it and the slicer stops changing temperature
            if (steps) node.userData = node.userData.with(TEMPERATURE_STEPS_KEY, steps);
            document.modelManager.addNode(node);
        }
        document.visual.update();
    });
}

function row(text: string, field: HTMLElement) {
    return div({ style: { display: "contents" } }, label({ textContent: text }), field);
}

/** Calibration prints: a temperature tower, a tolerance test and an overhang test. */
@command({
    key: "create.calibration",
    icon: "icon-calibration",
    isApplicationCommand: true,
})
export class CalibrationCommand implements ICommand {
    async execute(app: IApplication): Promise<void> {
        const test = select(
            { onkeydown: (e) => e.stopPropagation() },
            ...CALIBRATION_TESTS.map((t) =>
                option({ value: t, textContent: I18n.translate(`calibration.${t}`) }),
            ),
        );
        const material = select(
            { onkeydown: (e) => e.stopPropagation() },
            ...Object.keys(TOWER_RANGES).map((m) => option({ value: m, textContent: m })),
        );
        test.value = "tower";
        material.value = "PLA";
        const materialRow = row(I18n.translate("calibration.material"), material);
        test.addEventListener("change", () => {
            materialRow.style.display = test.value === "tower" ? "contents" : "none";
        });
        const content = div(
            {
                style: {
                    display: "grid",
                    gridTemplateColumns: "auto auto",
                    justifyContent: "start",
                    alignItems: "center",
                    gap: "10px 16px",
                },
            },
            row(I18n.translate("calibration.test"), test),
            materialRow,
            label({
                textContent: I18n.translate("calibration.hint"),
                style: { opacity: "0.7", fontSize: "12px", gridColumn: "1 / -1", contain: "inline-size" },
            }),
        );
        PubSub.default.pub("showDialog", "command.create.calibration", content, async () => {
            const chosen = test.value as CalibrationTest;
            const document =
                app.activeView?.document ??
                (await app.newDocument(I18n.translate("command.create.calibration")));
            PubSub.default.pub("showToast", "bolt.busy");
            const font = await loadBundledFont();
            setTimeout(() => {
                const built = buildCalibration(chosen, material.value, font.isOk ? font.value : undefined);
                if (!built.isOk) {
                    PubSub.default.pub("showToast", "error.default:{0}", built.error);
                    return;
                }
                placeCalibration(document, built.value);
                if (built.value.temperatureSteps) PubSub.default.pub("showToast", "calibration.towerReady");
            }, 50);
        });
    }
}
