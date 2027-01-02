import { marked } from 'marked';
import {
  createContext,
  createElement,
  type ReactNode,
  useContext,
  useMemo,
} from 'react';
import { normalizeMarkdownSource } from './markdownModel';
import './markdown.css';

export interface MarkdownImageInfo {
  src: string;
  alt: string;
  title: string;
}

interface MarkdownInteractionValue {
  renderInlineText?: (text: string) => ReactNode;
  renderImage?: (image: MarkdownImageInfo) => ReactNode;
}

const MarkdownInteractionContext = createContext<MarkdownInteractionValue>({});

function MarkdownTextContent({
  text,
  allowInlineText,
}: {
  text: string;
  allowInlineText: boolean;
}) {
  const interaction = useContext(MarkdownInteractionContext);
  if (allowInlineText && interaction.renderInlineText) {
    return <>{interaction.renderInlineText(text)}</>;
  }
  return <>{text}</>;
}

function MarkdownImage({ src, alt, title }: MarkdownImageInfo) {
  const interaction = useContext(MarkdownInteractionContext);
  const rendered = interaction.renderImage?.({ src, alt, title });
  if (rendered !== undefined && rendered !== null) {
    return <>{rendered}</>;
  }
  return (
    <img
      src={src}
      alt={alt}
      title={title}
      loading="lazy"
      className="ui-md-img"
    />
  );
}

const SAFE_URL_PATTERN = /^(https?:|mailto:|tel:|\/|#)/i;
const URL_PROTOCOL_PATTERN = /^[a-z][a-z0-9+.-]*:/i;
const CODE_LANGUAGE_PATTERN = /^[a-z0-9_+-]+$/i;

function safeUrl(value: unknown): string | undefined {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (!raw || raw.startsWith('//')) return undefined;
  if (URL_PROTOCOL_PATTERN.test(raw) && !SAFE_URL_PATTERN.test(raw)) {
    return undefined;
  }
  return raw;
}

function renderInlineTokens(tokens: any[], allowInlineText = true): ReactNode {
  const nodes: ReactNode[] = [];
  for (const token of tokens) {
    const key = `${token.type}-${nodes.length}`;
    switch (token.type) {
      case 'text':
      case 'escape':
        nodes.push(
          <span key={key}>
            {Array.isArray(token.tokens) && token.tokens.length ? (
              renderInlineTokens(token.tokens, allowInlineText)
            ) : (
              <MarkdownTextContent
                text={token.text ?? ''}
                allowInlineText={allowInlineText}
              />
            )}
          </span>,
        );
        break;
      case 'strong':
        nodes.push(
          <strong key={key}>
            {renderInlineTokens(token.tokens ?? [], allowInlineText)}
          </strong>,
        );
        break;
      case 'em':
        nodes.push(
          <em key={key}>
            {renderInlineTokens(token.tokens ?? [], allowInlineText)}
          </em>,
        );
        break;
      case 'del':
        nodes.push(
          <del key={key}>
            {renderInlineTokens(token.tokens ?? [], allowInlineText)}
          </del>,
        );
        break;
      case 'codespan':
        nodes.push(
          <code key={key} className="ui-md-codespan">
            {token.text}
          </code>,
        );
        break;
      case 'br':
        nodes.push(<br key={key} />);
        break;
      case 'link': {
        const href = safeUrl(token.href);
        const content = renderInlineTokens(
          token.tokens ?? [{ type: 'text', text: token.text ?? '' }],
          false,
        );
        if (!href) {
          nodes.push(<span key={key}>{content}</span>);
          break;
        }
        const external = !href.startsWith('#');
        nodes.push(
          <a
            key={key}
            href={href}
            className="ui-md-link"
            target={external ? '_blank' : undefined}
            rel={external ? 'noreferrer noopener' : undefined}
          >
            {content}
          </a>,
        );
        break;
      }
      case 'image': {
        const src = safeUrl(token.href);
        if (!src) {
          nodes.push(<span key={key}>{token.text ?? ''}</span>);
          break;
        }
        nodes.push(
          <MarkdownImage
            key={key}
            src={src}
            alt={token.text || ''}
            title={token.title || ''}
          />,
        );
        break;
      }
      case 'html':
        nodes.push(<span key={key}>{token.raw ?? ''}</span>);
        break;
      default:
        nodes.push(<span key={key}>{token.text ?? token.raw ?? ''}</span>);
    }
  }
  return nodes;
}

function renderChildren(tokens: any[]): ReactNode {
  const nodes: ReactNode[] = [];
  const push = (node: ReactNode) => {
    if (node !== null && node !== undefined && node !== '') nodes.push(node);
  };
  for (const token of tokens) {
    const key = `${token.type}-${nodes.length}`;
    switch (token.type) {
      case 'space':
        break;
      case 'heading':
        push(
          <HeadingBlock
            key={key}
            level={token.depth}
            tokens={token.tokens ?? []}
          />,
        );
        break;
      case 'paragraph':
        push(
          <p key={key} className="ui-md-p">
            {renderInlineTokens(token.tokens ?? [])}
          </p>,
        );
        break;
      case 'text':
        push(
          <p key={key} className="ui-md-p">
            {Array.isArray(token.tokens) && token.tokens.length
              ? renderInlineTokens(token.tokens)
              : token.text}
          </p>,
        );
        break;
      case 'code': {
        const rawLang =
          typeof token.lang === 'string'
            ? token.lang.trim().split(/\s+/)[0]
            : '';
        const lang = CODE_LANGUAGE_PATTERN.test(rawLang) ? rawLang : '';
        push(
          <pre key={key} className="ui-md-pre">
            <code
              className={lang ? `ui-md-code language-${lang}` : 'ui-md-code'}
            >
              {token.text}
            </code>
          </pre>,
        );
        break;
      }
      case 'blockquote':
        push(
          <blockquote key={key} className="ui-md-quote">
            {renderChildren(token.tokens ?? [])}
          </blockquote>,
        );
        break;
      case 'list':
        push(<ListBlock key={key} token={token} />);
        break;
      case 'table':
        push(<TableBlock key={key} token={token} />);
        break;
      case 'hr':
        push(<hr key={key} className="ui-md-hr" />);
        break;
      case 'html':
        push(<span key={key}>{token.raw ?? ''}</span>);
        break;
      default:
        push(<span key={key}>{token.raw ?? token.text ?? ''}</span>);
    }
  }
  return nodes;
}

function HeadingBlock({ level, tokens }: { level: number; tokens: any[] }) {
  const tag = `h${Math.min(Math.max(level, 1), 6)}`;
  return createElement(
    tag,
    { className: 'ui-md-heading' },
    renderInlineTokens(tokens),
  );
}

function renderListItemContent(item: any): ReactNode {
  const tokens = item.tokens ?? [];
  if (tokens.length === 1 && tokens[0].type === 'text') {
    const textToken = tokens[0];
    return renderInlineTokens(
      Array.isArray(textToken.tokens) && textToken.tokens.length
        ? textToken.tokens
        : [{ type: 'text', text: textToken.text ?? '' }],
    );
  }
  return renderChildren(tokens);
}

function ListBlock({ token }: { token: any }) {
  const ordered = token.ordered === true;
  const body: ReactNode[] = [];
  for (const item of token.items ?? []) {
    const key = `item-${body.length}`;
    const content = renderListItemContent(item);
    if (item.task) {
      body.push(
        <li key={key} className="ui-md-li ui-md-li-task">
          <input
            type="checkbox"
            checked={item.checked === true}
            readOnly
            disabled
          />
          <span>{content}</span>
        </li>,
      );
    } else {
      body.push(
        <li key={key} className="ui-md-li">
          {content}
        </li>,
      );
    }
  }
  if (ordered) {
    const start = token.start ? Number(token.start) : undefined;
    return (
      <ol className="ui-md-ol" start={start}>
        {body}
      </ol>
    );
  }
  return <ul className="ui-md-ul">{body}</ul>;
}

function TableBlock({ token }: { token: any }) {
  const header: ReactNode[] = [];
  for (const cell of token.header ?? []) {
    header.push(
      <th
        key={`head-${header.length}`}
        style={cell.align ? { textAlign: cell.align } : undefined}
      >
        {renderInlineTokens(cell.tokens ?? [])}
      </th>,
    );
  }
  const rows: ReactNode[] = [];
  for (const row of token.rows ?? []) {
    const cells: ReactNode[] = [];
    for (const cell of row ?? []) {
      cells.push(
        <td
          key={`cell-${cells.length}`}
          style={cell.align ? { textAlign: cell.align } : undefined}
        >
          {renderInlineTokens(cell.tokens ?? [])}
        </td>,
      );
    }
    rows.push(<tr key={`row-${rows.length}`}>{cells}</tr>);
  }
  return (
    <div className="ui-md-table-wrap">
      <table className="ui-md-table">
        <thead>
          <tr>{header}</tr>
        </thead>
        <tbody>{rows}</tbody>
      </table>
    </div>
  );
}

interface MarkdownProps {
  text: string;
  className?: string;
  renderInlineText?: (text: string) => ReactNode;
  renderImage?: (image: MarkdownImageInfo) => ReactNode;
}

export function Markdown(props: MarkdownProps) {
  const tokens = useMemo(
    () =>
      marked.lexer(normalizeMarkdownSource(props.text ?? ''), {
        gfm: true,
        breaks: true,
      }) as any[],
    [props.text],
  );
  const interaction = useMemo<MarkdownInteractionValue>(
    () => ({
      renderInlineText: props.renderInlineText,
      renderImage: props.renderImage,
    }),
    [props.renderInlineText, props.renderImage],
  );
  return (
    <MarkdownInteractionContext.Provider value={interaction}>
      <div className={props.className ? `ui-md ${props.className}` : 'ui-md'}>
        {renderChildren(tokens)}
      </div>
    </MarkdownInteractionContext.Provider>
  );
}
