// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    type CommandKeys,
    CommandStore,
    Config,
    formatShortcutKey,
    type IApplication,
    type IView,
    Localize,
    PubSub,
    ShortcutProfiles,
    VisualNode,
} from "@chili3d/core";
import { button, createIcon, div, span } from "@chili3d/element";
import style from "./contextMenu.module.css";
import { isSketchLike, MULTI_PART_TOOLS, SINGLE_PART_TOOLS, SKETCH_TOOLS } from "./selectionBar";

/** Right-click on empty space: start something new. */
export const EMPTY_SPACE_TOOLS: CommandKeys[] = [
    "sketch.create",
    "feature.primitiveBox",
    "feature.primitiveCylinder",
    "create.text",
    "create.printBox",
    "create.boltNut",
    "create.hinge",
    "create.calibration",
    "library.open",
    "file.import",
];

/** Right-click on one part: the bar's tools plus the print-only ones that do not fit in the bar. */
export const PART_MENU_TOOLS: CommandKeys[] = [
    ...SINGLE_PART_TOOLS.filter((key) => key !== "modify.deleteNode"),
    "feature.hole",
    "feature.thread",
    "feature.faceText",
    "modify.fit",
    "feature.elephantFoot",
    "modify.splitForBed",
    "modify.supportBlocker",
    "modify.supportEnforcer",
    "modify.partPrintSettings",
    "library.save",
    "edit.rename",
    "modify.deleteNode",
];

/** The menu's sections, in this order: change the shape, place it, make it printable, the rest. */
const MENU_SECTIONS: readonly (readonly string[])[] = [
    [
        "feature.pressPull",
        "feature.fillet",
        "feature.chamfer",
        "feature.shell",
        "feature.hole",
        "feature.thread",
        "feature.faceText",
    ],
    ["feature.fuse", "feature.cut", "feature.common", "modify.fit"],
    [
        "modify.moveArrows",
        "modify.duplicate",
        "modify.align",
        "modify.mirror",
        "modify.arrayArrows",
        "modify.scale",
    ],
    [
        "modify.dropToBed",
        "modify.layFlat",
        "modify.arrangeOnBed",
        "feature.elephantFoot",
        "modify.splitForBed",
        "modify.supportBlocker",
        "modify.supportEnforcer",
        "modify.partPrintSettings",
    ],
];

/**
 * A long menu in sections, as Shapr3D separates its own: each tool goes in the first section
 * that lists it, the tools no section lists (hide, delete, anything new) close the menu in their
 * own order, and an empty section is left out.
 */
export function menuSections(tools: CommandKeys[]): CommandKeys[][] {
    const sections: CommandKeys[][] = MENU_SECTIONS.map((keys) => tools.filter((key) => keys.includes(key)));
    const listed = new Set(MENU_SECTIONS.flat());
    sections.push(tools.filter((key) => !listed.has(key)));
    return sections.filter((section) => section.length > 0);
}

/** The menu for this many picked parts (0 = clicked on empty space). */
export function menuFor(count: number): CommandKeys[] {
    if (count === 0) return EMPTY_SPACE_TOOLS;
    return count > 1 ? MULTI_PART_TOOLS : PART_MENU_TOOLS;
}

/** The active profile's key for a command ("Q", "Shift+C"), or "" when it has none. */
export function shortcutOf(key: CommandKeys): string {
    const bound = (ShortcutProfiles[Config.instance.navigation3D] ?? {})[key];
    if (!bound) return "";
    return (Array.isArray(bound) ? bound : [bound]).map(formatShortcutKey).join(" / ");
}

/** The part under the pointer, if any: what a right-click acts on. */
function partAt(view: IView, x: number, y: number): VisualNode | undefined {
    for (const visual of view.detectVisual(x, y)) {
        const node = (visual as { node?: unknown }).node;
        if (node instanceof VisualNode) return node;
    }
    return undefined;
}

/**
 * The viewport's right-click menu, as in Shapr3D: on a part it picks that part (unless it is
 * already among the picked ones) and lists what can be done with it; on empty space it lists what
 * can be made. Nothing shows while a command runs.
 */
export class ViewportContextMenu extends HTMLElement {
    constructor(readonly app: IApplication) {
        super();
        this.className = style.root;
        this.hidden = true;
    }

    connectedCallback() {
        this.parentElement?.addEventListener("contextmenu", this.onContextMenu);
        window.addEventListener("pointerdown", this.onPointerDown, true);
        window.addEventListener("keydown", this.onKeyDown, true);
    }

    disconnectedCallback() {
        this.parentElement?.removeEventListener("contextmenu", this.onContextMenu);
        window.removeEventListener("pointerdown", this.onPointerDown, true);
        window.removeEventListener("keydown", this.onKeyDown, true);
    }

    private readonly onContextMenu = (e: MouseEvent) => {
        e.preventDefault();
        const view = this.app.activeView;
        const dom = view?.dom;
        const host = this.parentElement;
        if (!view || !dom || !host || this.app.executingCommand !== undefined) return;
        const rect = dom.getBoundingClientRect();
        const part = partAt(view, e.clientX - rect.left, e.clientY - rect.top);
        const selection = view.document.selection;
        if (!part) selection.clearSelection();
        else if (!selection.getSelectedNodes().includes(part)) selection.setSelectedNodes([part], false);
        const count = part ? selection.getSelectedNodes().filter((n) => n instanceof VisualNode).length : 0;
        const sketch = count === 1 && part !== undefined && isSketchLike(part);
        this.show(
            sketch ? SKETCH_TOOLS : menuFor(count),
            e.clientX - host.getBoundingClientRect().left,
            e.clientY - host.getBoundingClientRect().top,
        );
    };

    private readonly onPointerDown = (e: PointerEvent) => {
        if (!this.hidden && !this.contains(e.target as Node)) this.hidden = true;
    };

    private readonly onKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Escape" && !this.hidden) {
            this.hidden = true;
            e.stopPropagation();
        }
    };

    show(tools: CommandKeys[], x: number, y: number) {
        // a short menu (empty space, a sketch) reads fine as one list
        const sections = tools.length > 8 ? menuSections(tools) : [tools];
        this.replaceChildren(
            ...sections.flatMap((section, i) => [
                ...(i > 0 ? [div({ className: style.separator })] : []),
                ...section.map((key) => this.item(key)),
            ]),
        );
        this.hidden = false;
        const host = this.parentElement;
        const maxX = (host?.clientWidth ?? Number.POSITIVE_INFINITY) - this.offsetWidth - 4;
        const maxY = (host?.clientHeight ?? Number.POSITIVE_INFINITY) - this.offsetHeight - 4;
        this.style.left = `${Math.max(4, Math.min(x, maxX))}px`;
        this.style.top = `${Math.max(4, Math.min(y, maxY))}px`;
    }

    private item(key: CommandKeys) {
        const icon = createIcon(CommandStore.getComandData(key)?.icon ?? "icon-select");
        icon.classList.add(style.icon);
        return button(
            {
                className: style.item,
                dataset: { command: key },
                onclick: () => {
                    this.hidden = true;
                    PubSub.default.pub("executeCommand", key);
                },
            },
            icon,
            span({ textContent: new Localize(`command.${key}`) }),
            span({ className: style.shortcut, textContent: shortcutOf(key) }),
        );
    }
}

customElements.define("kneed-viewport-menu", ViewportContextMenu);
