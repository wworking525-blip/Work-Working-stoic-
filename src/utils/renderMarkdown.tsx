import React from 'react';

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let i = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={`${keyPrefix}-b-${i++}`} className="font-semibold text-zinc-900">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={`${keyPrefix}-c-${i++}`}
          className="px-1 py-0.5 rounded bg-zinc-200/70 font-mono text-[11px] text-zinc-900"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <em key={`${keyPrefix}-i-${i++}`} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

/**
 * Minimal, XSS-safe Markdown renderer returning React nodes (no dangerouslySetInnerHTML).
 * Handles headings (#, ##, ###), horizontal rules (---), bullet/numbered lists,
 * inline **bold**, *italic*, and `code`.
 */
export function renderSimpleMarkdown(source: string): React.ReactNode {
  const lines = (source || '').replace(/\r\n/g, '\n').split('\n');
  const nodes: React.ReactNode[] = [];
  let listItems: string[] = [];
  let listOrdered = false;

  const flushList = (idx: number) => {
    if (listItems.length === 0) return;
    const Tag = listOrdered ? 'ol' : 'ul';
    nodes.push(
      <Tag
        key={`list-${idx}`}
        className={`${listOrdered ? 'list-decimal' : 'list-disc'} pl-5 space-y-1 text-xs text-zinc-800`}
      >
        {listItems.map((item, liIdx) => (
          <li key={`li-${idx}-${liIdx}`} className="leading-relaxed">
            {renderInline(item, `li-${idx}-${liIdx}`)}
          </li>
        ))}
      </Tag>
    );
    listItems = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(idx);
      return;
    }
    if (/^---+$/.test(line)) {
      flushList(idx);
      nodes.push(<hr key={`hr-${idx}`} className="border-zinc-200 my-2" />);
      return;
    }
    const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      flushList(idx);
      const level = headingMatch[1].length;
      const cls =
        level === 1
          ? 'text-sm font-extrabold text-zinc-900 pt-1'
          : level === 2
          ? 'text-[13px] font-bold text-zinc-900 pt-1'
          : 'text-xs font-bold text-zinc-900 pt-0.5';
      nodes.push(
        <div key={`h-${idx}`} className={cls}>
          {renderInline(headingMatch[2], `h-${idx}`)}
        </div>
      );
      return;
    }
    const bulletMatch = line.match(/^[-*]\s+(.+)$/);
    if (bulletMatch) {
      if (listItems.length > 0 && listOrdered) flushList(idx);
      listOrdered = false;
      listItems.push(bulletMatch[1]);
      return;
    }
    const numMatch = line.match(/^\d+\.\s+(.+)$/);
    if (numMatch) {
      if (listItems.length > 0 && !listOrdered) flushList(idx);
      listOrdered = true;
      listItems.push(numMatch[1]);
      return;
    }
    flushList(idx);
    nodes.push(
      <p key={`p-${idx}`} className="text-xs text-zinc-800 leading-relaxed">
        {renderInline(line, `p-${idx}`)}
      </p>
    );
  });

  flushList(lines.length);
  return <div className="space-y-2 font-sans">{nodes}</div>;
}
