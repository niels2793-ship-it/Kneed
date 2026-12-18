// Part of the Kneed project, under the AGPL-3.0 License.
//
// The Printen panel's list of past prints, with a button to print again with the same settings.

import { I18n, PubSub } from "@chili3d/core";
import { button, div, span } from "@chili3d/element";
import { forgetPrint, HISTORY_KEY, loadHistory, type PrintRecord, reuseSettings } from "./printHistory";
import style from "./printPanel.module.css";
import { formatDuration } from "./slicer";

/** "18 dec 14:05". */
export function shortDate(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const month = d.toLocaleString(I18n.currentLanguage(), { month: "short" });
    const time = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    return `${d.getDate()} ${month} ${time}`;
}

/** "1 u 20 min · 42 g · PLA · klaar". */
export function describeRecord(r: PrintRecord): string {
    const kinds = [...new Set(r.slots.map((s) => s.kind).filter(Boolean))].join("+");
    const outcome =
        r.outcome === "stopped"
            ? I18n.translate("history.stopped", Math.round(r.percent ?? 0))
            : I18n.translate(r.outcome === "done" ? "history.done" : "history.sent");
    return [
        r.seconds === undefined ? "" : formatDuration(r.seconds),
        r.grams === undefined ? "" : `${Math.round(r.grams)} g`,
        kinds,
        outcome,
    ]
        .filter((part) => part !== "")
        .join(" · ");
}

export class PrintHistoryView extends HTMLElement {
    private readonly details = document.createElement("details");
    private readonly summary = document.createElement("summary");
    private readonly list = div({ className: style.stockList });

    constructor() {
        super();
        this.details.className = style.more;
        this.details.append(this.summary, this.list);
        this.append(this.details);
    }

    connectedCallback() {
        window.addEventListener(HISTORY_KEY, this.render);
        this.render();
    }

    disconnectedCallback() {
        window.removeEventListener(HISTORY_KEY, this.render);
    }

    private readonly render = () => {
        const history = loadHistory();
        this.hidden = history.length === 0;
        this.summary.replaceChildren(span({ textContent: I18n.translate("history.title", history.length) }));
        this.list.replaceChildren(...history.map((r) => this.row(r)));
    };

    private row(record: PrintRecord) {
        const colors = div({ className: style.historyColors });
        for (const slot of record.slots) {
            const swatch = span({ className: style.swatch });
            swatch.style.backgroundColor = slot.color ?? "transparent";
            colors.append(swatch);
        }
        const again = button({
            className: style.secondary,
            onclick: () => {
                reuseSettings(record);
                PubSub.default.pub("showToast", "history.reused");
            },
        });
        again.append(span({ textContent: I18n.translate("history.reuse") }));
        const forget = button({
            className: style.secondary,
            title: I18n.translate("history.forget"),
            onclick: () => forgetPrint(record.id),
        });
        forget.append(span({ textContent: "×" }));
        return div(
            { className: style.slotRow },
            colors,
            div(
                { className: style.stockText },
                span({ textContent: `${shortDate(record.at)} · ${record.name}` }),
                span({ className: style.hint, textContent: describeRecord(record) }),
            ),
            again,
            forget,
        );
    }
}

customElements.define("kneed-print-history", PrintHistoryView);
