import React from 'react';

interface MarkdownLiteProps {
  content: string;
  className?: string;
}

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // Matches **bold**, *italic*, or `code`
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={`${keyPrefix}-b-${idx}`} className="font-bold text-zinc-950">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={`${keyPrefix}-c-${idx}`}
          className="px-1 py-0.5 rounded bg-zinc-100 border border-zinc-200 font-mono text-[11px] text-zinc-900"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={`${keyPrefix}-i-${idx}`} className="italic text-zinc-700">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = match.index + token.length;
    idx += 1;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

/**
 * Lightweight, XSS-safe Markdown renderer built strictly with React elements.
 * Supports headings, bold, italic, inline code, bullet/numbered lists,
 * blockquotes, horizontal rules, and dual-speaker podcast lines.
 */
export const MarkdownLite: React.FC<MarkdownLiteProps> = ({ content, className = '' }) => {
  const lines = (content || '').replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];

  let i = 0;
  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push(<hr key={`hr-${i}`} className="border-zinc-200 my-2.5" />);
      i += 1;
      continue;
    }

    // Headings (#, ##, ###)
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2].replace(/\s+#+$/, '');
      const cls =
        level === 1
          ? 'text-sm font-extrabold text-zinc-950 pt-1'
          : level === 2
            ? 'text-xs font-extrabold uppercase tracking-wider text-zinc-900 pt-1.5 border-b border-zinc-100 pb-1'
            : 'text-xs font-bold text-zinc-900 pt-1';
      blocks.push(
        <div key={`h-${i}`} className={cls}>
          {renderInline(text, `h-${i}`)}
        </div>
      );
      i += 1;
      continue;
    }

    // Blockquote (> ...)
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push(
        <blockquote
          key={`q-${i}`}
          className="pl-3 border-l-2 border-zinc-900 bg-zinc-50 py-1.5 pr-2 rounded-r text-zinc-700 italic text-xs"
        >
          {quoteLines.map((ql, qi) => (
            <p key={qi}>{renderInline(ql, `q-${i}-${qi}`)}</p>
          ))}
        </blockquote>
      );
      continue;
    }

    // Unordered list (- , * , • )
    if (/^([-*•])\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^([-*•])\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^([-*•])\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="list-disc pl-4 space-y-1 text-xs text-zinc-800">
          {items.map((item, li) => (
            <li key={li} className="leading-relaxed">
              {renderInline(item, `ul-${i}-${li}`)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list (1. , 2. )
    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+[.)]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ol key={`ol-${i}`} className="list-decimal pl-4 space-y-1 text-xs text-zinc-800">
          {items.map((item, li) => (
            <li key={li} className="leading-relaxed">
              {renderInline(item, `ol-${i}-${li}`)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Podcast speaker label: e.g. "DR. MAYA:" or "[Host]:" or "**Alex:**"
    const speakerMatch = trimmed.match(/^(\*\*)?(\[?[A-Z][A-Za-z.\s]{1,28}\]?)(\*\*)?:\s*(.+)$/);
    if (speakerMatch) {
      const speaker = speakerMatch[2].replace(/[[\]]/g, '').trim();
      const rest = speakerMatch[4];
      blocks.push(
        <div
          key={`sp-${i}`}
          className="flex flex-col sm:flex-row sm:items-start gap-1 sm:gap-2 p-2 rounded-lg bg-zinc-50 border border-zinc-200/80"
        >
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-zinc-900 text-white shrink-0 self-start">
            {speaker}
          </span>
          <p className="text-xs text-zinc-800 leading-relaxed flex-1">
            {renderInline(rest, `sp-${i}`)}
          </p>
        </div>
      );
      i += 1;
      continue;
    }

    // Standard paragraph
    const paraLines: string[] = [trimmed];
    i += 1;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,4}\s+|[-*•]\s+|\d+[.)]\s+|>\s?|-{3,}|\*{3,})/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }
    blocks.push(
      <p key={`p-${i}`} className="text-xs text-zinc-800 leading-relaxed">
        {renderInline(paraLines.join(' '), `p-${i}`)}
      </p>
    );
  }

  return <div className={`space-y-2.5 ${className}`}>{blocks}</div>;
};
