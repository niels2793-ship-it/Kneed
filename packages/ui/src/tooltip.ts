// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import style from "./tooltip.module.css";

/** How long the pointer rests on a control before its name shows (the OS waits about a second). */
export const TOOLTIP_DELAY = 350;

/**
 * Replaces the browser's own `title` tooltips under `root` with one styled bubble: quicker, in the
 * app's look, and with the shortcut in brackets set apart. The `title` stays the source — it is
 * only lent to the bubble while the pointer is on the control, so the OS tooltip does not show
 * as well, and handed back when the pointer leaves.
 */
export function installTooltips(root: HTMLElement) {
    const bubble = document.createElement("div");
    bubble.className = style.tooltip;
    bubble.hidden = true;
    document.body.append(bubble);

    let owner: HTMLElement | undefined;
    let text = "";
    let timer: ReturnType<typeof setTimeout> | undefined;

    const release = () => {
        clearTimeout(timer);
        bubble.hidden = true;
        if (owner && !owner.title) owner.title = text;
        owner = undefined;
    };

    root.addEventListener("pointerover", (e) => {
        const target = (e.target as Element).closest?.<HTMLElement>("[title]");
        if (target === owner) return;
        release();
        if (!target?.title || !root.contains(target)) return;
        owner = target;
        text = target.title;
        target.title = "";
        timer = setTimeout(() => show(bubble, target, text), TOOLTIP_DELAY);
    });
    root.addEventListener("pointerout", (e) => {
        if (owner && !owner.contains(e.relatedTarget as Node | null)) release();
    });
    root.addEventListener("pointerdown", release, true);
    return bubble;
}

function show(bubble: HTMLElement, target: HTMLElement, text: string) {
    const match = /^(.*?)\s*\(([^()]+)\)$/.exec(text);
    bubble.replaceChildren(match ? match[1] : text);
    if (match) {
        const key = document.createElement("span");
        key.className = style.key;
        key.textContent = match[2];
        bubble.append(key);
    }
    bubble.hidden = false;
    const rect = target.getBoundingClientRect();
    const width = bubble.offsetWidth;
    const left = Math.min(Math.max(4, rect.left + rect.width / 2 - width / 2), window.innerWidth - width - 4);
    const below = rect.bottom + 6 + bubble.offsetHeight < window.innerHeight;
    bubble.style.left = `${left}px`;
    bubble.style.top = `${below ? rect.bottom + 6 : rect.top - 6 - bubble.offsetHeight}px`;
}
