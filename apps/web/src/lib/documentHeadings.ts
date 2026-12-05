export type Heading = { id: string; text: string; level: number };
type MarkdownNode = {
  type: string;
  depth?: number;
  value?: string;
  children?: MarkdownNode[];
  data?: { hProperties?: Record<string, unknown> };
};
const nodeText = (node: MarkdownNode): string =>
  node.value ?? node.children?.map(nodeText).join('') ?? '';
const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s+/g, '-');
export function headingId(text: string, used: Map<string, number>) {
  const base = slug(text);
  const count = used.get(base) || 0;
  used.set(base, count + 1);
  return count ? `${base}-${count}` : base;
}
export function extractHeadings(content: string): Heading[] {
  const used = new Map<string, number>();
  let fence = false;
  return content.split('\n').flatMap((line) => {
    if (/^\s*```/.test(line)) {
      fence = !fence;
      return [];
    }
    const match = !fence && /^(#{1,3})\s+(.+)$/.exec(line);
    if (!match) return [];
    const text = match[2].replace(/[*`_]/g, '');
    return [{ id: headingId(text, used), text, level: match[1].length }];
  });
}
export function remarkHeadingIds() {
  return (tree: unknown) => {
    const used = new Map<string, number>();
    const visit = (node: MarkdownNode) => {
      if (node.type === 'heading') {
        node.data = {
          ...node.data,
          hProperties: { ...node.data?.hProperties, id: headingId(nodeText(node), used) },
        };
      }
      node.children?.forEach(visit);
    };
    visit(tree as MarkdownNode);
  };
}
