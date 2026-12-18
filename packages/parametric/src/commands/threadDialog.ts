// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    I18n,
    type I18nKeys,
    type IDocument,
    METRIC_SIZES,
    type MetricSize,
    pitchesOf,
    pitchRange,
    projectThreadMemory,
    readEverywhereThreads,
    recognizeMetric,
    rememberedThread,
    type ThreadChoice,
    type ThreadSeat,
} from "@chili3d/core";

export const CUSTOM_PITCH = "custom";

const mm = (n: number) => String(n).replace(".", ",");

/** The label of a pitch in the list: "1,25 mm (grof, standaard)" or "1 mm (fijn)". */
export function pitchLabel(m: MetricSize, pitch: number): string {
    const kind = I18n.translate(pitch === m.pitch ? "thread.coarse" : "thread.fine");
    return `${mm(pitch)} mm (${kind})`;
}

function element<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    props: Partial<HTMLElementTagNameMap[K]> = {},
) {
    const e = window.document.createElement(tag);
    Object.assign(e, props);
    e.addEventListener("keydown", (event) => event.stopPropagation());
    return e;
}

function row(label: I18nKeys, control: HTMLElement) {
    const line = element("label");
    line.style.cssText = "display: contents;";
    const text = element("span", { textContent: I18n.translate(label) });
    line.append(text, control);
    return line;
}

export interface ThreadDialog {
    content: HTMLElement;
    size: HTMLSelectElement;
    pitch: HTMLSelectElement;
    customPitch: HTMLInputElement;
    clearance: HTMLInputElement;
    leftHand: HTMLInputElement;
    /** The choice the fields hold, or the i18n key of what is wrong with them. */
    read(): ThreadChoice | I18nKeys;
}

/**
 * The thread dialog for a seat: the size the face was drawn for preselected (an 8 mm hole is
 * M8), its pitch list with the pitch this project (or else any project) last used for that
 * size chosen, a typed pitch, the clearance a hole gets, and the hand.
 */
export function threadDialog(seat: ThreadSeat, document: IDocument): ThreadDialog {
    const project = projectThreadMemory(document);
    const everywhere = readEverywhereThreads();
    const found = recognizeMetric(seat.radius * 2, seat.inside);
    const size = element("select");
    for (const m of METRIC_SIZES) {
        size.append(element("option", { value: m.size, textContent: m.size }));
    }
    size.value = found.metric.size;
    const pitch = element("select");
    const customPitch = element("input", { type: "number", step: "0.05", min: "0.2" });
    customPitch.style.width = "80px";
    const clearance = element("input", { type: "number", step: "0.05", min: "0", max: "1" });
    clearance.style.width = "80px";
    const leftHand = element("input", { type: "checkbox" });
    const metric = () => METRIC_SIZES.find((m) => m.size === size.value) ?? found.metric;

    const fill = () => {
        const m = metric();
        const start = rememberedThread(m, project, everywhere);
        pitch.replaceChildren(
            ...pitchesOf(m).map((p) =>
                element("option", {
                    value: String(p),
                    textContent: pitchLabel(m, p),
                    selected: p === start.pitch,
                }),
            ),
            element("option", { value: CUSTOM_PITCH, textContent: I18n.translate("thread.customPitch") }),
        );
        pitch.value = pitchesOf(m).includes(start.pitch) ? String(start.pitch) : CUSTOM_PITCH;
        customPitch.value = String(start.pitch);
        clearance.value = String(start.clearance);
        showCustom();
    };
    const customRow = row("thread.pitchValue", customPitch);
    const showCustom = () => {
        const on = pitch.value === CUSTOM_PITCH;
        for (const child of customRow.children) (child as HTMLElement).style.display = on ? "" : "none";
    };
    size.addEventListener("change", fill);
    pitch.addEventListener("change", showCustom);
    fill();

    const what = element("span", {
        textContent: I18n.translate(`thread.found.${found.how}`)
            .replace("{0}", I18n.translate(seat.inside ? "thread.aHole" : "thread.aPin"))
            .replace("{1}", mm(Math.round(seat.radius * 20) / 10))
            .replace("{2}", found.metric.size),
    });
    what.style.cssText = "grid-column: 1 / -1; font-weight: 600;";
    const hint = element("span", {
        textContent: I18n.translate(seat.inside ? "thread.hintHole" : "thread.hintPin"),
    });
    hint.style.cssText = "grid-column: 1 / -1; opacity: 0.7; font-size: 12px; contain: inline-size;";
    const content = element("div");
    content.style.cssText =
        "display: grid; grid-template-columns: auto auto; justify-content: start; align-items: center; gap: 10px 16px;";
    content.append(what, row("bolt.size", size), row("thread.pitch", pitch), customRow);
    if (seat.inside) content.append(row("thread.clearance", clearance));
    content.append(row("thread.leftHand", leftHand), hint);

    const read = (): ThreadChoice | I18nKeys => {
        const m = metric();
        const p =
            pitch.value === CUSTOM_PITCH ? Number(customPitch.value.replace(",", ".")) : Number(pitch.value);
        const range = pitchRange(m);
        if (!Number.isFinite(p) || p < range.min || p > range.max) return "thread.badPitch";
        const play = Number(clearance.value.replace(",", "."));
        if (!Number.isFinite(play) || play < 0 || play > 1) return "thread.badClearance";
        return { metric: m, pitch: p, clearance: play, leftHand: leftHand.checked };
    };
    return { content, size, pitch, customPitch, clearance, leftHand, read };
}
