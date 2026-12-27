import * as vscode from "vscode";
import type { RaastaDiffs } from "./diff-panel.js";
import { orderSides, type Pair } from "./diff-sides.js";
import { commitOrder } from "./git.js";

/** Fills a panel with a page that shows one document. Disposing the result takes the page off the panel. */
export type OpenPage = (document: vscode.TextDocument, panel: vscode.WebviewPanel) => vscode.Disposable;

interface Pane {
  readonly document: vscode.TextDocument;
  readonly panel: vscode.WebviewPanel;
  readonly page: vscode.Disposable;
  readonly tab: vscode.Tab | undefined;
}

/**
 * VS Code shows a diff in a custom editor as two editors next to each other, and tells neither about
 * the other. This finds the two halves and replaces their pages with ones that mark the changes.
 */
export class DiffTabs implements vscode.Disposable {
  /** The sides of the text diffs that were reopened in a custom editor, by their new tab. */
  private readonly reopened = new WeakMap<vscode.Tab, Pair<vscode.Uri>>();
  private newest: vscode.Tab | undefined;
  private readonly single = new Set<Pane>();
  private readonly subscription: vscode.Disposable;

  constructor(private readonly diffs: RaastaDiffs) {
    // "Reopen Editor With" activates the extension, then opens the new tab and only then closes the old one.
    this.subscription = vscode.window.tabGroups.onDidChangeTabs(({ opened, closed }) => {
      for (const { input } of closed)
        if (input instanceof vscode.TabInputTextDiff && this.newest) this.reopened.set(this.newest, input);
      this.newest = opened.at(-1) ?? this.newest;
    });
  }

  dispose(): void {
    this.subscription.dispose();
  }

  /** An editor that shows single documents with `open`, and the halves of a diff with their changes. */
  editor(open: OpenPage): vscode.CustomTextEditorProvider {
    return {
      resolveCustomTextEditor: (document, panel) => {
        const tab = tabOf(panel);
        const pane = { document, panel, page: open(document, panel), tab };
        panel.onDidDispose(() => {
          this.single.delete(pane);
          pane.page.dispose();
        });
        const other = [...this.single].find((p) => p.tab === tab);
        this.single.add(pane);
        if (tab && other && !isSingle(tab)) void this.join(pane, other, tab);
      },
    };
  }

  /** Show the changes in the two halves of a diff. */
  private async join(a: Pane, b: Pane, tab: vscode.Tab): Promise<void> {
    const [x, y] = [a.document.uri, b.document.uri];
    const uris = orderSides(x, y, tab.label, this.reopened.get(tab)) ?? (await commitOrder(x, y));
    // The tab may have been closed in the meantime.
    if (!uris || !this.single.has(a) || !this.single.has(b)) return;
    const [original, modified] = uris.original === x ? [a, b] : [b, a];
    for (const pane of [original, modified]) {
      this.single.delete(pane);
      pane.page.dispose();
    }
    this.diffs.showSides({ original: original.panel, modified: modified.panel }, uris);
  }
}

/** The tab of a panel that VS Code is just opening. Both halves of a diff have the same one. */
const tabOf = ({ viewColumn }: vscode.WebviewPanel) =>
  vscode.window.tabGroups.all.find((group) => group.viewColumn === viewColumn)?.activeTab;

/** VS Code has no public type for the tab of a diff in a custom editor, but it has one for a single editor. */
const isSingle = (tab: vscode.Tab) => tab.input instanceof vscode.TabInputCustom;
