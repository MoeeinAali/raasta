import { execFileSync } from "node:child_process";
import type { EditorView, Workbench } from "./harness.js";

export const git = (cwd: string, ...args: string[]) =>
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", ...args], {
    cwd,
  });

export const commit = (dir: string) => {
  git(dir, "init", "-q");
  git(dir, "add", ".");
  git(dir, "commit", "-qm", "x");
};

/** The text of everything that a view marks as `added`, `removed` and so on. */
export const marks = (view: EditorView, mark: string) =>
  view.frame.locator(`[data-rst-diff="${mark}"]`).evaluateAll((all) => all.map((el) => el.textContent));

export const compare = (bench: Workbench, a: string, b: string) =>
  bench.host(
    async (vscode, a, b) =>
      void (await vscode.commands.executeCommand("vscode.diff", vscode.Uri.file(a), vscode.Uri.file(b))),
    bench.path(a),
    bench.path(b),
  );
