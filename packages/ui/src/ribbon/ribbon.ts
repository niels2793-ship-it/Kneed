// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    advancedMode,
    Binding,
    type CommandKeys,
    CommandStore,
    Config,
    I18n,
    type IApplication,
    type ICommand,
    type IConverter,
    type IDocument,
    type IView,
    Localize,
    Logger,
    onAdvancedModeChanged,
    PubSub,
    Result,
    type Ribbon,
    type RibbonGroup,
    type RibbonTab,
    type RibbonTabKeys,
} from "@chili3d/core";
import { collection, createIcon, div, label, span, svg } from "@chili3d/element";
import { isEmptyDocument } from "../viewport/emptyHint";
import { currentWorkspace, onWorkspaceChanged, setWorkspace, type Workspace } from "../workspace";
import style from "./ribbon.module.css";
import { RibbonPushButton } from "./ribbonButton";
import { RibbonGroupElement } from "./ribbonGroup";

export const QuickButton = (command: ICommand) => {
    const data = CommandStore.getComandData(command);
    if (!data) {
        Logger.warn("commandData is undefined");
        return span({ textContent: "null" });
    }

    const icon = createIcon(data.icon);
    icon.classList.add(style.icon);
    return span(
        {
            title: new Localize(`command.${data.key}`),
            onclick: () => PubSub.default.pub("executeCommand", data.key),
        },
        icon,
    );
};

class ViewActiveConverter implements IConverter<IView> {
    constructor(
        readonly target: IView,
        readonly style: string,
        readonly activeStyle: string,
    ) {}

    convert(value: IView): Result<string> {
        return Result.ok(this.target === value ? `${this.style} ${this.activeStyle}` : this.style);
    }
}

class ActivedRibbonTabConverter implements IConverter<RibbonTab> {
    constructor(
        readonly tab: RibbonTab,
        readonly style: string,
        readonly activeStyle: string,
    ) {}

    convert(value: RibbonTab): Result<string> {
        return Result.ok(this.tab === value ? `${this.style} ${this.activeStyle}` : this.style);
    }
}

class DisplayConverter<T> implements IConverter<T> {
    constructor(readonly predicate: (value: T) => boolean) {}

    convert(value: T): Result<string> {
        return Result.ok(this.predicate(value) ? "" : "none");
    }
}

/** The tab every Kneed user works in; the others show only in the advanced mode. */
const DESIGN_TAB: RibbonTabKeys = "ribbon.tab.design";

/** Shows or hides every tab but Ontwerpen and the contextual ones (sketch mode). */
export function applyAdvancedMode(ribbon: Ribbon, on: boolean) {
    const design = ribbon.tabs.find((tab) => tab.tabName === DESIGN_TAB);
    for (const tab of ribbon.tabs) {
        if (tab.contextual || tab === design) continue;
        tab.visible = on;
        if (!on && ribbon.activeTab === tab && design) ribbon.activeTab = design;
    }
}

export class RibbonUI extends HTMLElement {
    private tabsPanel?: HTMLElement;
    private readonly segments = new Map<Workspace, HTMLElement>();
    private readonly stops: (() => void)[] = [];

    constructor(
        readonly app: IApplication,
        readonly dataContent: Ribbon,
    ) {
        super();
        this.className = style.root;
        this.append(this.header(), this.ribbonTabs());
        this.applyAdvanced(advancedMode());
        // plug-ins add their tab later
        this.dataContent.tabs.onCollectionChanged?.(() => this.applyAdvanced(advancedMode()));
        this.showWorkspace(currentWorkspace());
    }

    private watched?: IDocument;

    /** Follows the open design: a tool that needs a shape shows once there is something to use it on. */
    private readonly watchDocument = (view: IView | undefined) => {
        this.watched?.modelManager.removeNodeObserver(this.showForContent);
        this.watched = view?.document;
        this.watched?.modelManager.addNodeObserver(this.showForContent);
        this.showForContent();
    };

    private readonly onApplicationChanged = (property: PropertyKey) => {
        if (property !== "executingCommand") return;
        this.tabsPanel?.classList.toggle(style.busy, this.app.executingCommand !== undefined);
    };

    private readonly showForContent = () => {
        const empty = this.watched !== undefined && isEmptyDocument(this.watched);
        if (this.classList.contains(style.emptyDesign) === empty) return;
        this.classList.toggle(style.emptyDesign, empty);
        if (this.tabsPanel) fitRibbon(this.tabsPanel);
    };

    private railHost?: HTMLElement;

    /**
     * Where the tools float while Kneed is in its simple mode: over the model, as a short list at
     * the left edge, instead of a bar across the window. The advanced mode keeps the classic bar.
     */
    floatToolsOver(host: HTMLElement) {
        this.railHost = host;
        if (typeof ResizeObserver !== "undefined") new ResizeObserver(this.followHost).observe(host);
        window.addEventListener("resize", this.followHost);
        this.placeTools(advancedMode());
    }

    private placeTools(advanced: boolean) {
        const panel = this.tabsPanel;
        if (!panel) return;
        const rail = !advanced && this.railHost !== undefined;
        panel.classList.toggle(style.rail, rail);
        panel.classList.toggle(RAIL, rail);
        this.followHost();
        fitRibbon(panel);
    }

    /** The floating list covers exactly the model view, wherever the side panels leave it. */
    private readonly followHost = () => {
        const panel = this.tabsPanel;
        if (!panel || !this.railHost) return;
        const rail = panel.classList.contains(RAIL);
        const box = this.railHost.getBoundingClientRect();
        const edges = { left: box.left, top: box.top, width: box.width, height: box.height };
        for (const [edge, value] of Object.entries(edges))
            panel.style.setProperty(edge, rail ? `${value}px` : "");
    };

    private applyAdvanced(on: boolean) {
        applyAdvancedMode(this.dataContent, on);
        this.classList.toggle(style.advanced, on);
        this.placeTools(on);
    }

    private readonly showWorkspace = (workspace: Workspace) => {
        for (const [name, element] of this.segments)
            element.classList.toggle(style.segmentOn, name === workspace);
        this.tabsPanel?.style.setProperty("display", workspace === "print" ? "none" : "");
    };

    private header() {
        return div({ className: style.titleBar }, this.leftPanel(), this.centerPanel(), this.rightPanel());
    }

    /** Ontwerpen | Printen, the first choice in the bar. */
    private workspaceSwitch() {
        const segment = (workspace: Workspace, key: "ribbon.tab.design" | "ribbon.tab.print") => {
            const element = div({
                className: style.segment,
                textContent: new Localize(key),
                onclick: () => setWorkspace(workspace),
            });
            this.segments.set(workspace, element);
            return element;
        };
        return div(
            { className: style.workspaceSwitch },
            segment("design", "ribbon.tab.design"),
            segment("print", "ribbon.tab.print"),
        );
    }

    private leftPanel() {
        return div(
            { className: style.left },
            div(
                { className: style.appIcon, onclick: () => PubSub.default.pub("displayHome", true) },
                svg({ className: style.icon, icon: "icon-chili" }),
                span({ id: "appName", textContent: "Kneed", title: `Kneed v${__KNEED_VERSION__}` }),
            ),
            this.workspaceSwitch(),
            div(
                { className: style.ribbonTitlePanel },
                svg({
                    className: style.home,
                    icon: "icon-home",
                    onclick: () => PubSub.default.pub("displayHome", true),
                }),
                collection({
                    className: style.quickCommands,
                    sources: this.dataContent.quickCommands,
                    template: (command: CommandKeys) => QuickButton(command as any),
                }),
                span({ className: style.split }),
                div({ className: style.tabHeaders }, this.createRibbonHeader()),
            ),
        );
    }

    private createRibbonHeader() {
        return collection({
            sources: this.dataContent.tabs,
            template: (tab: RibbonTab) => {
                const converter = new ActivedRibbonTabConverter(tab, style.tabHeader, style.activedTab);
                return label({
                    className: new Binding(this.dataContent, "activeTab", converter),
                    textContent: new Localize(tab.tabName),
                    style: {
                        display: new Binding(
                            tab,
                            "visible",
                            new DisplayConverter((visible: boolean) => visible),
                        ),
                    },
                    onclick: () => {
                        this.dataContent.activeTab = tab;
                    },
                });
            },
        });
    }

    private centerPanel() {
        return div(
            { className: style.center },
            collection({
                className: style.views,
                sources: this.app.views,
                template: (view) => this.createViewItem(view),
            }),
            svg({
                className: style.new,
                icon: "icon-plus",
                title: I18n.translate("command.doc.new"),
                onclick: () => PubSub.default.pub("executeCommand", "doc.new"),
            }),
        );
    }

    private createViewItem(view: IView) {
        return div(
            {
                className: new Binding(
                    this.app,
                    "activeView",
                    new ViewActiveConverter(view, style.tab, style.active),
                ),
                onclick: () => {
                    this.app.activeView = view;
                },
            },
            div({ className: style.name }, span({ textContent: new Binding(view.document, "name") })),
            svg({
                className: style.close,
                icon: "icon-times",
                onclick: (e) => {
                    e.stopPropagation();
                    view.close();
                },
            }),
        );
    }

    /** Finding a command, and the assistant: always in the same corner. */
    private rightPanel() {
        return div(
            { className: style.right },
            div(
                {
                    className: style.searchBox,
                    onclick: () => PubSub.default.pub("toggleCommandSearch"),
                },
                svg({ icon: "icon-search" }),
                span({ textContent: new Localize("ribbon.searchCommand") }),
                span({ className: style.kbd, textContent: "/" }),
            ),
            div(
                {
                    className: style.aiButton,
                    onclick: () => PubSub.default.pub("executeCommand", "ai.toggleChat"),
                },
                span({ textContent: "✦" }),
                span({ textContent: new Localize("command.ai.toggleChat") }),
            ),
        );
    }

    private ribbonTabs() {
        const panel = collection({
            className: style.tabContentPanel,
            sources: this.dataContent.tabs,
            template: (tab: RibbonTab) => this.ribbonTab(tab),
        });
        const fit = () => requestAnimationFrame(() => fitRibbon(panel));
        if (typeof ResizeObserver !== "undefined") new ResizeObserver(fit).observe(panel);
        panel.addEventListener("scroll", () => markScrollEdges(panel), { passive: true });
        panel.addEventListener("wheel", (e) => wheelScroll(panel, e), { passive: false });
        // test doubles of the ribbon may not be observable
        this.dataContent.onPropertyChanged?.((property) => {
            if (property === "activeTab") fit();
        });
        this.tabsPanel = panel;
        return panel;
    }

    private ribbonTab(tab: RibbonTab) {
        return collection({
            className: style.groupPanel,
            dataset: { tab: tab.tabName },
            sources: tab.groups,
            style: {
                display: new Binding(
                    this.dataContent,
                    "activeTab",
                    new DisplayConverter((tb: RibbonTab) => tab === tb),
                ),
            },
            template: (group: RibbonGroup) => new RibbonGroupElement(group),
        });
    }

    connectedCallback(): void {
        Config.instance.onPropertyChanged(this.handleConfigChanged);
        PubSub.default.sub("activeViewChanged", this.watchDocument);
        this.watchDocument(this.app.activeView);
        this.app.onPropertyChanged?.(this.onApplicationChanged);
        this.stops.push(
            () => this.app.removePropertyChanged?.(this.onApplicationChanged),
            () => PubSub.default.remove("activeViewChanged", this.watchDocument),
            () => this.watchDocument(undefined),
            onWorkspaceChanged(this.showWorkspace),
            onAdvancedModeChanged((on) => this.applyAdvanced(on)),
        );
    }

    disconnectedCallback(): void {
        Config.instance.removePropertyChanged(this.handleConfigChanged);
        for (const stop of this.stops.splice(0)) stop();
    }

    private readonly handleConfigChanged = (prop: keyof Config) => {
        if (prop === "navigation3D") {
            this.querySelectorAll(customElements.getName(RibbonPushButton)!).forEach((x) => {
                (x as RibbonPushButton).updateShortcut();
            });
        }
    };
}

customElements.define("chili-ribbon", RibbonUI);

const COMPACT = "ribbon-compact";
const ICONS = "ribbon-icons";
const NARROW = "ribbon-narrow";
/** Marks the tools panel while it floats over the model; a menu opened from it opens beside it. */
export const RAIL = "ribbon-rail";

const fits = (panel: HTMLElement) => panel.scrollWidth <= panel.clientWidth;

/**
 * Makes the active tab fit its window in the mildest way: tighter spacing first, then the widest
 * groups, one at a time, keep their small buttons as icons. With room to spare, every word stays.
 */
export function fitRibbon(panel: HTMLElement) {
    shrinkRibbon(panel);
    markScrollEdges(panel);
}

/** A plain mouse wheel over an overflowing ribbon scrolls it sideways — a mouse has no other way. */
export function wheelScroll(panel: HTMLElement, event: WheelEvent) {
    if (panel.scrollWidth <= panel.clientWidth || event.deltaX !== 0 || event.deltaY === 0) return;
    event.preventDefault();
    panel.scrollLeft += event.deltaY;
}

const MORE_LEFT = "ribbon-more-left";
const MORE_RIGHT = "ribbon-more-right";

/**
 * A ribbon that still overflows scrolls sideways; a fade on each side with more tools behind it
 * says so, instead of a button cut in half that reads as the last one.
 */
export function markScrollEdges(panel: HTMLElement) {
    const left = panel.scrollLeft > 1;
    const right = panel.scrollLeft + panel.clientWidth < panel.scrollWidth - 1;
    panel.classList.toggle(MORE_LEFT, left);
    panel.classList.toggle(MORE_RIGHT, right);
}

function shrinkRibbon(panel: HTMLElement) {
    panel.classList.remove(COMPACT, NARROW);
    for (const group of panel.querySelectorAll(`.${ICONS}`)) group.classList.remove(ICONS);
    if (panel.classList.contains(RAIL)) return;
    if (fits(panel)) return;
    panel.classList.add(COMPACT);
    const groups = [...panel.children]
        .filter((tab): tab is HTMLElement => tab instanceof HTMLElement && tab.style.display !== "none")
        .flatMap((tab) => [...tab.children] as HTMLElement[])
        .sort((a, b) => b.offsetWidth - a.offsetWidth);
    for (const group of groups) {
        if (fits(panel)) return;
        group.classList.add(ICONS);
    }
    // still too wide: the big buttons' names wrap onto two lines
    if (!fits(panel)) panel.classList.add(NARROW);
}
