/**
 * Keeps the two halves of a diff at the same place. A position counts rows, because the halves can
 * differ in width and then also in height.
 */
export class ScrollSync {
  /** Where this half was last put for the other one, which must not be reported back. */
  private placed: number | null = null;

  constructor(
    private readonly dom: HTMLElement,
    onScroll: (position: number) => void,
  ) {
    dom.addEventListener(
      "scroll",
      () => {
        const echo = this.placed !== null && Math.abs(dom.scrollTop - this.placed) < 1;
        this.placed = null;
        if (!echo) onScroll(toPosition(this.edges(), dom.scrollTop));
      },
      { passive: true },
    );
  }

  scrollTo(position: number): void {
    this.dom.scrollTop = toOffset(this.edges(), position);
    this.placed = this.dom.scrollTop;
  }

  /** The start of the page, of each row, and the end. */
  private edges(): number[] {
    const { dom } = this;
    const origin = dom.getBoundingClientRect().top - dom.scrollTop;
    const rows = [...dom.querySelectorAll(".rst-diff-row")].map((row) => row.getBoundingClientRect().top - origin);
    return [0, ...rows, dom.scrollHeight];
  }
}

/** The number of the last edge before an offset, plus the part of the way to the next one. */
export function toPosition(edges: readonly number[], offset: number): number {
  const index = Math.min(
    Math.max(
      edges.findLastIndex((edge) => edge <= offset),
      0,
    ),
    edges.length - 2,
  );
  const [from, to] = [edges[index]!, edges[index + 1]!];
  return index + (to > from ? Math.min(Math.max((offset - from) / (to - from), 0), 1) : 0);
}

export function toOffset(edges: readonly number[], position: number): number {
  const index = Math.min(Math.floor(position), edges.length - 2);
  const [from, to] = [edges[index]!, edges[index + 1]!];
  return from + (to - from) * Math.min(position - index, 1);
}
