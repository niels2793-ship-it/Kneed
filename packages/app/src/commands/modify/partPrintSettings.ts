// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    command,
    I18n,
    type IApplication,
    type ICommand,
    PART_SETTING_LIMITS,
    PubSub,
    partPrintSettings,
    setPartPrintSettings,
} from "@chili3d/core";
import { div, input, label } from "@chili3d/element";

const FIELDS = [
    ["infill", "partSettings.infill"],
    ["walls", "partSettings.walls"],
] as const;

/** An empty field follows the Printen panel (null); anything else must be a number in range. */
export function readPartField(text: string, field: "infill" | "walls"): number | null | "bad" {
    const trimmed = text.trim().replace(",", ".").replace("%", "");
    if (trimmed === "") return null;
    const value = Number(trimmed);
    const { min, max } = PART_SETTING_LIMITS[field];
    return Number.isFinite(value) && value >= min && value <= max ? Math.round(value) : "bad";
}

/** Infill and walls for the selected parts alone; an empty field keeps the Printen panel's value. */
@command({ key: "modify.partPrintSettings", icon: "icon-partPrintSettings" })
export class PartPrintSettingsCommand implements ICommand {
    async execute(app: IApplication): Promise<void> {
        const document = app.activeView?.document;
        const nodes = document?.selection.getSelectedNodes() ?? [];
        if (!document || nodes.length === 0) {
            PubSub.default.pub("showToast", "toast.select.noSelected");
            return;
        }
        const current = partPrintSettings(nodes[0]);
        const inputs = FIELDS.map(([field]) =>
            input({
                value: current[field]?.toString() ?? "",
                placeholder: I18n.translate("partSettings.followPanel"),
                style: { width: "120px" },
                onkeydown: (e) => e.stopPropagation(),
            }),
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
                textContent: I18n.translate("partSettings.hint"),
                style: {
                    opacity: "0.7",
                    fontSize: "12px",
                    gridColumn: "1 / -1",
                    contain: "inline-size",
                    justifySelf: "stretch",
                },
            }),
        );
        PubSub.default.pub("showDialog", "command.modify.partPrintSettings", content, () => {
            const infill = readPartField(inputs[0].value, "infill");
            const walls = readPartField(inputs[1].value, "walls");
            if (infill === "bad" || walls === "bad") {
                PubSub.default.pub("showToast", "partSettings.bad");
                return;
            }
            setPartPrintSettings(document, nodes, { infill, walls });
            PubSub.default.pub("showToast", "partSettings.saved");
        });
    }
}
