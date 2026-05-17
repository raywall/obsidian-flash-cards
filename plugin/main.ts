import {
  ItemView,
  MarkdownRenderer,
  MarkdownView,
  Notice,
  Plugin,
  TFile,
  WorkspaceLeaf,
  debounce,
  setIcon
} from "obsidian";

const VIEW_TYPE_FLASHCARDS = "flash-cards-presenter-view";
const CARD_BACKGROUNDS = [
  { value: "default", label: "Tema" },
  { value: "dark", label: "Escuro" },
  { value: "light", label: "Claro" },
  { value: "warm", label: "Quente" },
  { value: "blue", label: "Azul" },
  { value: "contrast", label: "Alto contraste" }
] as const;

type CardBackground = typeof CARD_BACKGROUNDS[number]["value"];

interface Flashcard {
  number: string;
  title: string;
  trigger: string;
  body: string;
  transition: string;
}

interface FlashCardsSettings {
  cardBackground: CardBackground;
}

const DEFAULT_SETTINGS: FlashCardsSettings = {
  cardBackground: "default"
};

export default class FlashCardsPlugin extends Plugin {
  settings: FlashCardsSettings = DEFAULT_SETTINGS;
  private view?: FlashCardsView;

  async onload() {
    await this.loadSettings();

    this.registerView(
      VIEW_TYPE_FLASHCARDS,
      (leaf) => {
        this.view = new FlashCardsView(leaf, this);
        return this.view;
      }
    );

    this.addRibbonIcon("presentation", "Abrir flashcards", () => {
      void this.activateView();
    });

    this.addCommand({
      id: "open-flash-cards-presenter",
      name: "Abrir flashcards na sidebar",
      callback: () => void this.activateView()
    });

    this.addCommand({
      id: "refresh-flash-cards-presenter",
      name: "Atualizar flashcards do arquivo ativo",
      callback: () => this.view?.refresh()
    });

    this.registerEvent(
      this.app.workspace.on("active-leaf-change", () => this.view?.scheduleRefresh())
    );

    this.registerEvent(
      this.app.workspace.on("editor-change", () => this.view?.scheduleRefresh())
    );

    this.registerEvent(
      this.app.vault.on("modify", (file) => {
        if (file instanceof TFile && file.extension === "md") {
          this.view?.scheduleRefresh();
        }
      })
    );
  }

  async activateView() {
    let leaf: WorkspaceLeaf | null | undefined = this.app.workspace.getLeavesOfType(VIEW_TYPE_FLASHCARDS).first();

    if (!leaf) {
      leaf = this.app.workspace.getRightLeaf(false) ?? this.app.workspace.getRightLeaf(true);
      if (!leaf) {
        new Notice("Nao foi possivel abrir a sidebar de flashcards.");
        return;
      }

      await leaf.setViewState({
        type: VIEW_TYPE_FLASHCARDS,
        active: true
      });
    }

    this.app.workspace.revealLeaf(leaf);
    this.view?.scheduleRefresh();
  }

  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }
}

class FlashCardsView extends ItemView {
  private cards: Flashcard[] = [];
  private currentIndex = 0;
  private fontScale = 1;
  private plugin: FlashCardsPlugin;
  private sourcePath = "";
  private cardEl?: HTMLElement;
  private bodyEl?: HTMLElement;
  private transitionEl?: HTMLElement;
  private triggerEl?: HTMLElement;
  private titleEl?: HTMLElement;
  private counterEl?: HTMLElement;
  private thumbsEl?: HTMLElement;
  private emptyEl?: HTMLElement;
  private backgroundSelectEl?: HTMLSelectElement;

  scheduleRefresh = debounce(() => this.refresh(), 250, true);

  constructor(leaf: WorkspaceLeaf, plugin: FlashCardsPlugin) {
    super(leaf);
    this.plugin = plugin;
  }

  getViewType(): string {
    return VIEW_TYPE_FLASHCARDS;
  }

  getDisplayText(): string {
    return "Flashcards";
  }

  getIcon(): string {
    return "presentation";
  }

  async onOpen() {
    this.renderShell();
    await this.refresh();
  }

  async refresh() {
    const markdownView = this.app.workspace.getActiveViewOfType(MarkdownView);
    const file = markdownView?.file ?? this.app.workspace.getActiveFile();

    if (!file || file.extension !== "md") {
      this.cards = [];
      this.sourcePath = "";
      this.renderEmpty("Abra uma nota markdown para gerar os flashcards.");
      return;
    }

    this.sourcePath = file.path;
    const markdown = markdownView?.file === file
      ? markdownView.editor.getValue()
      : await this.app.vault.cachedRead(file);
    this.cards = parseFlashcards(markdown);

    if (this.currentIndex >= this.cards.length) {
      this.currentIndex = Math.max(this.cards.length - 1, 0);
    }

    if (this.cards.length === 0) {
      this.renderEmpty("Nenhum card encontrado. Use titulos como: ### CARD 1: Meu topico");
      return;
    }

    this.renderCard();
  }

  private renderShell() {
    const container = this.containerEl.children[1];
    container.empty();
    container.addClass("flash-cards-view");

    const toolbar = container.createDiv("flash-cards-toolbar");
    const title = toolbar.createDiv("flash-cards-toolbar-title");
    setIcon(title.createSpan("flash-cards-toolbar-icon"), "presentation");
    title.createSpan({ text: "Flashcards" });

    const actions = toolbar.createDiv("flash-cards-actions");
    this.backgroundSelectEl = actions.createEl("select", {
      cls: "flash-cards-bg-select",
      attr: { "aria-label": "Cor de fundo do card", title: "Cor de fundo do card" }
    });

    CARD_BACKGROUNDS.forEach((background) => {
      this.backgroundSelectEl?.createEl("option", {
        text: background.label,
        value: background.value
      });
    });

    this.backgroundSelectEl.value = this.plugin.settings.cardBackground;
    this.backgroundSelectEl.addEventListener("change", () => {
      const value = this.backgroundSelectEl?.value as CardBackground;
      this.setCardBackground(value);
      void this.plugin.saveSettings();
    });

    actions.createEl("button", {
      cls: "flash-cards-icon-button",
      attr: { "aria-label": "Diminuir fonte", title: "Diminuir fonte" }
    }, (button) => {
      setIcon(button, "minus");
      button.addEventListener("click", () => this.changeFont(-0.1));
    });

    actions.createEl("button", {
      cls: "flash-cards-icon-button",
      attr: { "aria-label": "Aumentar fonte", title: "Aumentar fonte" }
    }, (button) => {
      setIcon(button, "plus");
      button.addEventListener("click", () => this.changeFont(0.1));
    });

    actions.createEl("button", {
      cls: "flash-cards-icon-button",
      attr: { "aria-label": "Atualizar", title: "Atualizar" }
    }, (button) => {
      setIcon(button, "refresh-cw");
      button.addEventListener("click", () => void this.refresh());
    });

    const stage = container.createDiv("flash-cards-stage");
    this.cardEl = stage.createDiv("flash-card");
    this.setCardBackground(this.plugin.settings.cardBackground);
    const header = this.cardEl.createDiv("flash-card-header");
    this.triggerEl = header.createDiv("flash-card-trigger");
    this.titleEl = this.cardEl.createEl("h2", "flash-card-title");
    this.bodyEl = this.cardEl.createDiv("flash-card-body markdown-rendered");
    this.transitionEl = this.cardEl.createDiv("flash-card-transition markdown-rendered");
    this.emptyEl = stage.createDiv("flash-cards-empty");
    this.thumbsEl = stage.createDiv("flash-cards-thumbs");

    const nav = stage.createDiv("flash-cards-nav");
    nav.createEl("button", {
      cls: "flash-cards-nav-button",
      attr: { "aria-label": "Card anterior", title: "Card anterior" }
    }, (button) => {
      setIcon(button, "chevron-left");
      button.addEventListener("click", () => this.goTo(this.currentIndex - 1));
    });

    this.counterEl = nav.createDiv("flash-cards-counter");

    nav.createEl("button", {
      cls: "flash-cards-nav-button flash-cards-nav-button-primary",
      attr: { "aria-label": "Proximo card", title: "Proximo card" }
    }, (button) => {
      setIcon(button, "chevron-right");
      button.addEventListener("click", () => this.goTo(this.currentIndex + 1));
    });

    this.registerDomEvent(window, "keydown", (event: KeyboardEvent) => {
      if (!this.containerEl.isShown()) return;

      if (event.key === "ArrowRight") {
        event.preventDefault();
        this.goTo(this.currentIndex + 1);
      }

      if (event.key === "ArrowLeft") {
        event.preventDefault();
        this.goTo(this.currentIndex - 1);
      }

      if (event.key === "+" || event.key === "=") {
        this.changeFont(0.1);
      }

      if (event.key === "-") {
        this.changeFont(-0.1);
      }
    });
  }

  private async renderCard() {
    const card = this.cards[this.currentIndex];
    if (!card || !this.cardEl || !this.bodyEl || !this.transitionEl || !this.triggerEl || !this.titleEl) return;

    this.emptyEl?.hide();
    this.cardEl.show();
    this.thumbsEl?.show();

    this.cardEl.style.setProperty("--flash-card-font-scale", String(this.fontScale));
    this.counterEl?.setText(`${card.number} / ${formatCount(this.cards.length)}`);
    this.triggerEl.setText(card.trigger || "Card de apresentacao");
    this.titleEl.setText(card.title);

    this.bodyEl.empty();
    await MarkdownRenderer.render(this.app, card.body, this.bodyEl, this.sourcePath, this);

    this.transitionEl.empty();
    if (card.transition) {
      await MarkdownRenderer.render(this.app, card.transition, this.transitionEl, this.sourcePath, this);
      this.transitionEl.show();
    } else {
      this.transitionEl.hide();
    }

    this.renderThumbs();
  }

  private renderThumbs() {
    if (!this.thumbsEl) return;

    this.thumbsEl.empty();
    this.cards.forEach((card, index) => {
      const thumb = this.thumbsEl!.createEl("button", {
        cls: `flash-card-thumb ${index === this.currentIndex ? "is-active" : ""}`,
        attr: { title: card.title }
      });
      thumb.createSpan({ cls: "flash-card-thumb-number", text: card.number });
      thumb.createSpan({ cls: "flash-card-thumb-title", text: card.title });
      thumb.addEventListener("click", () => this.goTo(index));
    });

    const activeThumb = this.thumbsEl.querySelector(".flash-card-thumb.is-active");
    activeThumb?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
  }

  private renderEmpty(message: string) {
    this.cardEl?.hide();
    this.thumbsEl?.hide();
    this.counterEl?.setText("00 / 00");

    if (this.emptyEl) {
      this.emptyEl.empty();
      this.emptyEl.createEl("p", { text: message });
      this.emptyEl.show();
    }
  }

  private goTo(index: number) {
    if (this.cards.length === 0) return;
    this.currentIndex = (index + this.cards.length) % this.cards.length;
    void this.renderCard();
  }

  private changeFont(delta: number) {
    this.fontScale = clamp(Number((this.fontScale + delta).toFixed(2)), 0.8, 1.8);
    this.cardEl?.style.setProperty("--flash-card-font-scale", String(this.fontScale));
  }

  private setCardBackground(background: CardBackground) {
    this.plugin.settings.cardBackground = background;
    this.backgroundSelectEl && (this.backgroundSelectEl.value = background);
    this.cardEl?.setAttr("data-card-bg", background);
  }
}

function parseFlashcards(markdown: string): Flashcard[] {
  const lines = markdown.split(/\r?\n/);
  const headings: { line: number; number: string; title: string }[] = [];

  lines.forEach((line, index) => {
    const match = line.match(/^#{1,6}\s+(?:\S+\s+)?CARD\s*(\d+)?\s*:?\s*(.*)$/i);
    if (!match) return;

    headings.push({
      line: index,
      number: match[1] ? formatCount(Number(match[1])) : "",
      title: match[2]?.trim() || "Sem titulo"
    });
  });

  return headings.map((heading, index) => {
    const nextHeading = headings[index + 1]?.line ?? lines.length;
    const block = lines.slice(heading.line + 1, nextHeading);
    const { trigger, contentLines } = extractTrigger(block);
    const { body, transition } = extractTransition(contentLines);
    const number = heading.number || formatCount(index + 1);

    return {
      number,
      title: heading.title,
      trigger,
      body: body.trim() || "_Sem conteudo para este card._",
      transition
    };
  });
}

function extractTrigger(lines: string[]) {
  const contentLines = [...lines];
  const firstContentIndex = contentLines.findIndex((line) => line.trim().length > 0);
  let trigger = "";

  if (firstContentIndex >= 0) {
    const match = contentLines[firstContentIndex].trim().match(/^\[([^\]]+)]$/);
    if (match) {
      trigger = match[1].trim();
      contentLines.splice(firstContentIndex, 1);
    }
  }

  return { trigger, contentLines };
}

function extractTransition(lines: string[]) {
  const transitionLines: string[] = [];
  const bodyLines: string[] = [];

  lines.forEach((line) => {
    if (/Link para a proxima (?:fase|frase)|Link para a próxima (?:fase|frase)|Transicao|Transição/i.test(line)) {
      transitionLines.push(toTipCallout(line));
      return;
    }

    bodyLines.push(line);
  });

  return {
    body: bodyLines.join("\n"),
    transition: transitionLines.join("\n")
  };
}

function toTipCallout(line: string): string {
  const cleanLine = line
    .trim()
    .replace(/^[-*+]\s+/, "")
    .replace(/^>\s?/, "");
  const separatorIndex = cleanLine.indexOf(":");

  if (separatorIndex < 0) {
    return `> [!TIP] Link para a próxima fase\n> ${stripMarkdownFence(cleanLine)}`;
  }

  const rawTitle = cleanLine.slice(0, separatorIndex);
  const rawContent = cleanLine.slice(separatorIndex + 1);
  const title = stripMarkdownFence(rawTitle).trim();
  const content = stripMarkdownFence(rawContent).trim();

  return [
    `> [!TIP] ${title}`,
    content ? `> ${content}` : ""
  ].filter(Boolean).join("\n");
}

function stripMarkdownFence(value: string): string {
  return value
    .trim()
    .replace(/^\*\*/, "")
    .replace(/\*\*$/, "")
    .replace(/^\*\*\s*/, "")
    .trim();
}

function formatCount(value: number): string {
  return String(value).padStart(2, "0");
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
