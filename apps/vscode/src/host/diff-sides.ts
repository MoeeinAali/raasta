/** The parts of a `vscode.Uri` that tell the versions of a file apart. */
export interface Address {
  readonly scheme: string;
  readonly path: string;
  readonly query: string;
  toString(): string;
}

export interface Pair<T> {
  readonly original: T;
  readonly modified: T;
}

export const keyOf = ({ original, modified }: Pair<Address>) => `${original.toString()}\n${modified.toString()}`;

/**
 * Two documents as the sides of a diff with this title, or null when nothing says which one is old, because
 * VS Code doesn't tell custom editors. `text` is the text diff that this one replaced.
 */
export function orderSides<T extends Address>(a: T, b: T, title: string, text?: Pair<Address>): Pair<T> | null {
  const forward = { original: a, modified: b };
  const backward = { original: b, modified: a };
  const textOrder = () => (text ? Number(keyOf(text) === keyOf(forward)) - Number(keyOf(text) === keyOf(backward)) : 0);
  // The stage comes last, because a diff can also show the way back to an older version.
  const order = titleOrder(a, b, title) || textOrder() || stageOrder(a, b);
  return order > 0 ? forward : order < 0 ? backward : null;
}

/** The ref of a document that the Git extension provides. An empty one stands for the index. */
export function refOf({ scheme, query }: Address): string | null {
  if (scheme !== "git") return null;
  try {
    const { ref } = JSON.parse(query) as { ref?: unknown };
    return typeof ref === "string" ? ref : null;
  } catch {
    return null;
  }
}

/** Positive when a title such as "a.md (1a2b3c4) ↔ a.md (9f8e7d6)" has `a` on the left, negative for the right. */
function titleOrder(a: Address, b: Address, title: string): number {
  const parts = title.split(ARROW);
  for (let i = 1; i < parts.length; i++) {
    const [left, right] = [parts.slice(0, i).join(ARROW), parts.slice(i).join(ARROW)];
    const side = (address: Address) => Number(isNamed(address, left)) - Number(isNamed(address, right));
    const order = side(a) - side(b);
    if (order) return order;
  }
  return 0;
}

const ARROW = " ↔ ";

function isNamed(address: Address, text: string): boolean {
  const ref = refOf(address);
  if (ref === null) return text === address.path.slice(address.path.lastIndexOf("/") + 1);
  return (text.match(/\b[0-9a-f]{4,40}\b/g) ?? []).some((hash) => ref.startsWith(hash));
}

/** Positive when `a` is the older version, negative when `b` is, and 0 when that isn't known. */
function stageOrder(a: Address, b: Address): number {
  const [x, y] = [stage(a), stage(b)];
  return x === null || y === null ? 0 : y - x;
}

/**
 * A change is first in the file on disk, then in the index and then in a commit, so a higher number is newer.
 * Documents of other extensions have no stage: they can be an older version, but also a proposal for a new one.
 */
function stage(address: Address): number | null {
  if (address.scheme === "file") return 2;
  const ref = refOf(address);
  // `~` is the index too, or the last commit for a file without staged changes.
  return ref === null ? null : ref === "" || ref === "~" ? 1 : 0;
}
