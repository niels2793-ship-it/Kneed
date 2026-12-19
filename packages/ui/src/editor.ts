// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { ChatPanel } from "@chili3d/ai";
import {
    I18n,
    type IApplication,
    type ICommand,
    type IDocument,
    type Material,
    PubSub,
    type Ribbon,
} from "@chili3d/core";
import { button, div } from "@chili3d/element";
import style from "./editor.module.css";
import { FloatPanel } from "./floatPanel";
import { onLayerView, showLayerView } from "./print/layerView";
import { PrintPanel } from "./print/printPanel";
import { ProjectView } from "./project";
import { PropertyView } from "./property";
import { MaterialDataContent, MaterialEditor } from "./property/material";
import { showVariablesPanel } from "./property/variables";
import { RibbonUI } from "./ribbon";
import { CommandContext } from "./ribbon/commandContext";
import { ViewportContextMenu } from "./selectionBar/contextMenu";
import { SelectionBar } from "./selectionBar/selectionBar";
import { Statusbar } from "./statusbar";
import { LayoutViewport } from "./viewport";
import { currentWorkspace, onWorkspaceChanged, setWorkspace, type Workspace } from "./workspace";

const CHAT_OPEN_KEY = "kneed.chatOpen";
const SIDEBAR_HIDDEN_KEY = "kneed.sidebarHidden";
const SIDEBAR_WIDTH_KEY = "kneed.sidebarWidth";
const SIDEBAR_SPLIT_KEY = "kneed.sidebarSplit";

/** A stored number within [min, max], or the fallback when there is none (or it is junk). */
export function storedNumber(key: string, fallback: number, min: number, max: number): number {
    const value = Number.parseFloat(localStorage.getItem(key) ?? "");
    return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

export class Editor extends HTMLElement {
    private readonly _viewportContainer: HTMLDivElement;
    private readonly _commandContextContainer = div({});
    private _contentEl: HTMLDivElement | null = null;
    private commandContext?: CommandContext;
    private chatDock?: HTMLElement;
    private chatPanel?: ChatPanel;
    private floatingChat?: FloatPanel;
    private printDock?: HTMLElement;
    private stopWorkspace?: () => void;
    private stopLayerView?: () => void;
    private layerOverlay?: HTMLElement;
    /** About a fifth of the window: roomy on a wide screen, not a third of a 1366 laptop. */
    /** What the user last dragged it to, else about a fifth of the window. */
    private _sidebarWidth: number = storedNumber(
        SIDEBAR_WIDTH_KEY,
        Math.round(Math.min(360, Math.max(280, window.innerWidth * 0.22))),
        180,
        Math.max(180, Math.floor(window.innerWidth * 0.6)),
    );
    private _chatWidth: number = 320;
    private _isResizingSidebar: boolean = false;
    private _sidebarEl: HTMLDivElement | null = null;
    private _projectView?: ProjectView;
    private _propertyView?: PropertyView;
    /**
     * The parts list is short for most designs; the properties below it — a part's sizes and
     * its feature list — get the larger share. The user's own split is kept between runs.
     */
    private _sidebarSplit: number = storedNumber(SIDEBAR_SPLIT_KEY, 0.34, 0.1, 0.9);

    constructor(
        readonly app: IApplication,
        readonly ribbonContent: Ribbon,
    ) {
        super();
        const viewport = new LayoutViewport(app);
        viewport.classList.add(style.viewport);
        this._viewportContainer = div(
            { className: style.viewportContainer },
            viewport,
            new SelectionBar(app),
            new ViewportContextMenu(app),
        );
        this.render();
        // Kneed opens with the whole width for the model; the assistant is one click away
        // (AI-assistent in the ribbon) and remembers being open.
        if (localStorage.getItem(CHAT_OPEN_KEY) === "1") this.showChat();
    }

    private render() {
        this._projectView = new ProjectView({ className: style.sidebarItem });
        this._propertyView = new PropertyView({ className: style.sidebarItem });
        this._sidebarEl = div(
            {
                className: style.sidebar,
                style: `width: ${this._sidebarWidth}px;`,
            },
            this._projectView,
            div({
                className: style.sidebarItemResizer,
                onpointerdown: (e: PointerEvent) => this._startSidebarItemResize(e),
            }),
            this._propertyView,
            div({
                className: style.sidebarResizer,
                onpointerdown: (e: PointerEvent) => this._startSidebarResize(e),
            }),
        );
        this.applySidebarSplit();
        this.setSidebarHidden(localStorage.getItem(SIDEBAR_HIDDEN_KEY) === "1");
        this._contentEl = div({ className: style.content }, this._sidebarEl, this._viewportContainer);
        this.append(
            div({ className: style.root }, this.ribbon(), this._contentEl, new Statusbar(style.statusbar)),
        );
        this.app.mainWindow?.appendChild(this);
    }

    private ribbon() {
        const ribbon = new RibbonUI(this.app, this.ribbonContent);
        ribbon.floatToolsOver(this._viewportContainer);
        return ribbon;
    }

    private ensureChatPanel(): ChatPanel {
        if (this.chatPanel) return this.chatPanel;
        const chat = new ChatPanel();
        chat.onClose = () => {
            this.hideChat();
            localStorage.setItem(CHAT_OPEN_KEY, "0");
        };
        chat.onDock = () => this.dockChat();
        this.attachDragToDetach(chat.header);
        this.chatPanel = chat;
        return chat;
    }

    private showChat() {
        if (this.chatDock || this.floatingChat) return;
        const chat = this.ensureChatPanel();
        chat.setFloating(false);

        const resizer = div({
            className: style.chatResizer,
            onpointerdown: (e: PointerEvent) => this._startChatResize(e),
        });
        this.chatDock = div({ className: style.rightPanel }, resizer, chat);
        this.chatDock.style.width = `${this._chatWidth}px`;
        this._contentEl?.append(this.chatDock);
    }

    private hideChat() {
        this.chatDock?.remove();
        this.chatDock = undefined;
        this.closeFloatingChat();
    }

    private closeFloatingChat() {
        if (this.floatingChat) {
            this.floatingChat.remove();
            this.floatingChat.dispose();
            this.floatingChat = undefined;
        }
    }

    /** The side panel folds away for the whole width and stays so until shown again. */
    private readonly toggleSidebar = () => {
        const hidden = !this._sidebarEl?.hidden;
        this.setSidebarHidden(hidden);
        localStorage.setItem(SIDEBAR_HIDDEN_KEY, hidden ? "1" : "0");
    };

    private setSidebarHidden(hidden: boolean) {
        if (this._sidebarEl) this._sidebarEl.hidden = hidden;
    }

    private readonly toggleChat = () => {
        if (this.chatDock || this.floatingChat) {
            this.hideChat();
            localStorage.setItem(CHAT_OPEN_KEY, "0");
        } else {
            this.showChat();
            localStorage.setItem(CHAT_OPEN_KEY, "1");
        }
    };

    private readonly askAssistant = (text: string) => {
        if (!this.chatDock && !this.floatingChat) {
            this.showChat();
            localStorage.setItem(CHAT_OPEN_KEY, "1");
        }
        this.chatPanel?.prefill(text);
    };

    private attachDragToDetach(header: HTMLElement) {
        header.addEventListener("pointerdown", (e: PointerEvent) => {
            if ((e.target as HTMLElement).closest("button")) return;
            const startX = e.clientX;
            const startY = e.clientY;
            this.trackPointerDrag((ev, stop) => {
                if (Math.abs(ev.clientX - startX) + Math.abs(ev.clientY - startY) > 6) {
                    this.detachChat(ev.clientX, ev.clientY);
                    stop();
                }
            });
        });
    }

    private trackPointerDrag(onMove: (ev: PointerEvent, stop: () => void) => void, onEnd?: () => void) {
        const onUp = () => {
            document.removeEventListener("pointermove", move);
            document.removeEventListener("pointerup", onUp);
            document.removeEventListener("pointercancel", onUp);
            onEnd?.();
        };
        const move = (ev: PointerEvent) => onMove(ev, onUp);
        document.addEventListener("pointermove", move);
        document.addEventListener("pointerup", onUp);
        document.addEventListener("pointercancel", onUp);
    }

    private detachChat(mouseX: number, mouseY: number) {
        const chat = this.chatPanel;
        if (!chat || !this.chatDock) return;
        this.chatDock?.remove();
        this.chatDock = undefined;
        chat.setFloating(true);

        this.floatingChat = new FloatPanel({
            title: "ai.title",
            content: chat,
            actions: chat.floatingActions(),
            width: 380,
            height: 520,
            x: Math.max(0, mouseX - 190),
            y: Math.max(0, mouseY - 16),
            onClose: () => {
                this.floatingChat = undefined;
            },
        });
        this.app.mainWindow?.appendChild(this.floatingChat);
    }

    private dockChat() {
        this.closeFloatingChat();
        this.showChat();
    }

    private _startChatResize(e: PointerEvent) {
        e.preventDefault();
        const dock = this.chatDock;
        if (!dock) return;
        const rect = dock.getBoundingClientRect();
        if (this.app.mainWindow) this.app.mainWindow.style.cursor = "ew-resize";
        this.trackPointerDrag(
            (ev) => {
                const minWidth = 220;
                const maxWidth = Math.floor(window.innerWidth * 0.6);
                this._chatWidth = Math.max(minWidth, Math.min(maxWidth, rect.right - ev.clientX));
                dock.style.width = `${this._chatWidth}px`;
            },
            () => {
                if (this.app.mainWindow) this.app.mainWindow.style.cursor = "";
            },
        );
    }

    private applySidebarSplit() {
        if (!this._projectView || !this._propertyView) return;
        this._projectView.style.flexGrow = `${this._sidebarSplit}`;
        this._propertyView.style.flexGrow = `${1 - this._sidebarSplit}`;
    }

    /**
     * Both panes keep their share of the sidebar's height as a ratio rather than a pixel
     * height, so the split survives a window resize instead of leaving one pane clamped.
     */
    private _startSidebarItemResize(e: PointerEvent) {
        e.preventDefault();
        const project = this._projectView;
        const property = this._propertyView;
        if (!project || !property) return;

        const top = project.getBoundingClientRect().top;
        const total = project.getBoundingClientRect().height + property.getBoundingClientRect().height;
        if (total <= 0) return;

        const minRatio = Math.min(0.5, 60 / total);
        if (this.app.mainWindow) this.app.mainWindow.style.cursor = "ns-resize";
        this.trackPointerDrag(
            (ev) => {
                const ratio = (ev.clientY - top) / total;
                this._sidebarSplit = Math.min(1 - minRatio, Math.max(minRatio, ratio));
                this.applySidebarSplit();
            },
            () => {
                localStorage.setItem(SIDEBAR_SPLIT_KEY, String(this._sidebarSplit));
                if (this.app.mainWindow) this.app.mainWindow.style.cursor = "";
            },
        );
    }

    private _startSidebarResize(e: PointerEvent) {
        e.preventDefault();
        this._isResizingSidebar = true;
        if (this.app.mainWindow) this.app.mainWindow.style.cursor = "ew-resize";
        this.trackPointerDrag(
            (ev) => {
                if (!this._isResizingSidebar) return;
                if (!this._sidebarEl) return;
                const sidebarRect = this._sidebarEl.getBoundingClientRect();
                let newWidth = ev.clientX - sidebarRect.left;
                const minWidth = 75;
                const maxWidth = Math.floor(window.innerWidth * 0.85);
                newWidth = Math.max(minWidth, Math.min(maxWidth, newWidth));
                this._sidebarWidth = newWidth;
                this._sidebarEl.style.width = `${newWidth}px`;
            },
            () => {
                this._isResizingSidebar = false;
                localStorage.setItem(SIDEBAR_WIDTH_KEY, String(this._sidebarWidth));
                if (this.app.mainWindow) this.app.mainWindow.style.cursor = "";
            },
        );
    }

    connectedCallback(): void {
        PubSub.default.sub("editMaterial", this._handleMaterialEdit);
        PubSub.default.sub("editVariables", this._handleVariablesEdit);
        PubSub.default.sub("openCommandContext", this.openContext);
        PubSub.default.sub("closeCommandContext", this.closeContext);
        PubSub.default.sub("toggleChatPanel", this.toggleChat);
        PubSub.default.sub("askAssistant", this.askAssistant);
        PubSub.default.sub("togglePrintPanel", this.togglePrint);
        PubSub.default.sub("toggleSidebar", this.toggleSidebar);
        this.stopWorkspace = onWorkspaceChanged(this.showWorkspace);
        this.stopLayerView = onLayerView(this.showLayers);
        this.showWorkspace(currentWorkspace());
    }

    disconnectedCallback(): void {
        PubSub.default.remove("editMaterial", this._handleMaterialEdit);
        PubSub.default.remove("editVariables", this._handleVariablesEdit);
        PubSub.default.remove("openCommandContext", this.openContext);
        PubSub.default.remove("closeCommandContext", this.closeContext);
        PubSub.default.remove("toggleChatPanel", this.toggleChat);
        PubSub.default.remove("askAssistant", this.askAssistant);
        PubSub.default.remove("togglePrintPanel", this.togglePrint);
        PubSub.default.remove("toggleSidebar", this.toggleSidebar);
        this.stopWorkspace?.();
        this.stopLayerView?.();
        this.closePrint();
        this.chatDock?.remove();
        this.chatDock = undefined;
        this.closeFloatingChat();
    }

    /** Ctrl+P and the Printen button switch between the two workspaces. */
    private readonly togglePrint = () => {
        setWorkspace(currentWorkspace() === "print" ? "design" : "print");
    };

    /**
     * Printen: the model on the bed with the print settings in a fixed panel on the right, the
     * parts list folded away. Ontwerpen: the design tools, no print panel.
     */
    private readonly showWorkspace = (workspace: Workspace) => {
        this.classList.toggle(style.printWorkspace, workspace === "print");
        if (workspace === "print") this.openPrint();
        else this.closePrint();
    };

    private openPrint() {
        if (this.printDock) return;
        this.printDock = div({ className: `${style.rightPanel} ${style.printDock}` }, new PrintPanel());
        // left of the assistant when it is docked
        if (this.chatDock) this._contentEl?.insertBefore(this.printDock, this.chatDock);
        else this._contentEl?.append(this.printDock);
    }

    private closePrint() {
        this.printDock?.remove();
        this.printDock = undefined;
        showLayerView(undefined);
    }

    /** The sliced layers over the model, with a way back to it. */
    private readonly showLayers = (preview: HTMLElement | undefined) => {
        this.layerOverlay?.remove();
        this.layerOverlay = undefined;
        this._viewportContainer.classList.toggle(style.showingLayers, preview !== undefined);
        if (!preview) return;
        const back = button({
            className: style.layerBack,
            textContent: I18n.translate("print.backToModel"),
            onclick: () => showLayerView(undefined),
        });
        this.layerOverlay = div({ className: style.layerOverlay }, preview, back);
        this._viewportContainer.append(this.layerOverlay);
    };

    private readonly openContext = (command: ICommand) => {
        if (this.commandContext) {
            this.closeContext();
        }
        this.commandContext = new CommandContext(command);
        this._commandContextContainer.append(this.commandContext);
        this._viewportContainer.append(this._commandContextContainer);
    };

    private readonly closeContext = () => {
        this.commandContext?.remove();
        this.commandContext?.dispose();
        this.commandContext = undefined;
        this._commandContextContainer.innerHTML = "";
    };

    private readonly _handleMaterialEdit = (
        document: IDocument,
        editingMaterial: Material,
        callback: (material: Material) => void,
    ) => {
        const context = new MaterialDataContent(document, callback, editingMaterial);
        this._viewportContainer.append(new MaterialEditor(context));
    };

    private readonly _handleVariablesEdit = (document: IDocument, onApplied: () => void) => {
        showVariablesPanel(document, onApplied);
    };
}

customElements.define("chili-editor", Editor);
