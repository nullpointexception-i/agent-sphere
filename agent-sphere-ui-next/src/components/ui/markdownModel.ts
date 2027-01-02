const FENCE_PATTERN = /^[ \t]{0,3}(`{3,}|~{3,})(.*)$/;
const HEADING_WITHOUT_SPACE_PATTERN = /^([ \t]{0,3})(#{1,6})(?!#)([^\s#].*)$/;
const HEADING_PATTERN = /^[ \t]{0,3}#{1,6}(?:\s|$)/;
const MARKDOWN_DOCUMENT_FENCE_PATTERN =
  /^```(?:markdown|md)[ \t]*\n([\s\S]*?)\n```[ \t]*$/i;

function isFenceStart(line: string): boolean {
  return FENCE_PATTERN.test(line);
}

function fenceMarker(line: string): string {
  const match = FENCE_PATTERN.exec(line);
  return match ? match[1] : '';
}

function splitTableCells(line: string): string[] {
  let trimmed = line.trim();
  const hasLeadingPipe = trimmed.startsWith('|');
  const hasTrailingPipe = trimmed.endsWith('|');
  if (hasLeadingPipe) trimmed = trimmed.slice(1);
  if (hasTrailingPipe && trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
  return trimmed.split('|').map((cell) => cell.trim());
}

function isTableDelimiterLine(line: string): boolean {
  if (!line.includes('|')) return false;
  const cells = splitTableCells(line);
  if (!cells.length) return false;
  return cells.every((cell) => /^:?-+:?$/.test(cell));
}

function normalizeDelimiterCell(cell: string): string {
  if (!/^:?-+:?$/.test(cell)) return cell;
  const left = cell.startsWith(':');
  const right = cell.endsWith(':');
  return `${left ? ':' : ''}---${right ? ':' : ''}`;
}

function normalizeTableDelimiterLine(line: string): string {
  if (!isTableDelimiterLine(line)) return line;
  const trimmed = line.trim();
  const hasLeadingPipe = trimmed.startsWith('|');
  const hasTrailingPipe = trimmed.endsWith('|');
  const cells = splitTableCells(line).map(normalizeDelimiterCell);
  const body = cells.join(' | ');
  return `${hasLeadingPipe ? '| ' : ''}${body}${hasTrailingPipe ? ' |' : ''}`;
}

function isTableRowLine(line: string): boolean {
  const trimmed = line.trim();
  return trimmed.length > 0 && trimmed.includes('|');
}

function normalizeLine(line: string): string {
  if (/^\s{0,3}```|^\s{0,3}~~~/i.test(line)) return line;
  if (HEADING_WITHOUT_SPACE_PATTERN.test(line)) {
    return line.replace(HEADING_WITHOUT_SPACE_PATTERN, '$1$2 $3');
  }
  if (isTableDelimiterLine(line)) return normalizeTableDelimiterLine(line);
  return line;
}

function unwrapMarkdownDocumentFence(text: string): string {
  const trimmed = text.trim();
  const match = MARKDOWN_DOCUMENT_FENCE_PATTERN.exec(trimmed);
  if (!match) return text;
  return match[1];
}

/**
 * Normalizes common malformed Markdown emitted by LLMs before lexing:
 * - heading markers without a following space (`##Title`)
 * - tables missing blank lines around them or merged into a heading line
 * - weak table delimiter cells (`|-|-|`)
 * - whole replies accidentally wrapped in a ```markdown fence
 *
 * Fenced code blocks are preserved verbatim.
 */
export function normalizeMarkdownSource(raw: string): string {
  let text = String(raw ?? '')
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n');
  text = unwrapMarkdownDocumentFence(text);

  const rawLines = text.split('\n');
  const normalized: string[] = [];
  let activeFence = '';
  for (const line of rawLines) {
    const marker = fenceMarker(line);
    if (activeFence) {
      normalized.push(line);
      if (
        marker &&
        marker[0] === activeFence[0] &&
        marker.length >= activeFence.length
      ) {
        activeFence = '';
      }
      continue;
    }
    if (marker) {
      activeFence = marker;
      normalized.push(line);
      continue;
    }
    normalized.push(normalizeLine(line));
  }

  const lines: string[] = [];
  let inTable = false;
  for (let index = 0; index < normalized.length; index += 1) {
    const line = normalized[index];
    const marker = fenceMarker(line);
    if (marker) {
      if (lines.length && lines[lines.length - 1].trim() !== '') {
        lines.push('');
      }
      lines.push(line);
      if (isFenceStart(line)) {
        const closingIndex = normalized.findIndex(
          (candidate, candidateIndex) =>
            candidateIndex > index &&
            fenceMarker(candidate)[0] === marker[0] &&
            fenceMarker(candidate).length >= marker.length,
        );
        const end = closingIndex === -1 ? normalized.length - 1 : closingIndex;
        for (let codeIndex = index + 1; codeIndex <= end; codeIndex += 1) {
          lines.push(normalized[codeIndex]);
        }
        index = end;
      }
      continue;
    }

    if (inTable) {
      if (line.trim() === '') {
        lines.push(line);
        inTable = false;
        continue;
      }
      if (isTableRowLine(line)) {
        lines.push(normalizeTableDelimiterLine(line));
        continue;
      }
      lines.push('');
      inTable = false;
    }

    const nextLine = normalized[index + 1];
    const startsTable =
      isTableRowLine(line) &&
      nextLine !== undefined &&
      isTableDelimiterLine(nextLine);

    if (startsTable) {
      if (HEADING_PATTERN.test(line)) {
        const pipeIndex = line.indexOf('|');
        if (pipeIndex > 0) {
          const heading = line.slice(0, pipeIndex).trimEnd();
          const tableHeader = line.slice(pipeIndex).trim();
          if (lines.length && lines[lines.length - 1].trim() !== '') {
            lines.push('');
          }
          lines.push(heading);
          lines.push('');
          lines.push(tableHeader);
          inTable = true;
          continue;
        }
      }
      if (lines.length && lines[lines.length - 1].trim() !== '') {
        lines.push('');
      }
      lines.push(line);
      inTable = true;
      continue;
    }

    lines.push(line);
  }

  return lines.join('\n');
}
