"use client";

import React from "react";

interface RichTextProps {
  text: string;
  knownChannelSlugs?: Set<string>;
  onSelectChannelSlug?: (slug: string) => void;
}

const TOKEN_REGEX =
  /(`[^`\n]+`|\*\*[^*\n]+\*\*|~~[^~\n]+~~|\*[^*\n]+\*|https?:\/\/[^\s<>()]+|@[a-zA-Z0-9_-]+|#[a-z0-9][a-z0-9-]*)/g;

function renderLine(
  line: string,
  lineIdx: number,
  knownChannelSlugs?: Set<string>,
  onSelectChannelSlug?: (slug: string) => void
): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  TOKEN_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null = TOKEN_REGEX.exec(line);

  while (match !== null) {
    if (match.index > lastIndex) {
      nodes.push(line.slice(lastIndex, match.index));
    }

    const token = match[0];
    const key = `${lineIdx}-${match.index}`;

    if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(
        <code
          key={key}
          className="font-mono-tabular rounded border border-[#E5E7EB] bg-[#F3F4F6] px-1.5 py-0.5 text-[12.5px] text-[#111827]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push(
        <strong key={key} className="font-semibold text-[#111827]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith("~~") && token.endsWith("~~")) {
      nodes.push(
        <del key={key} className="text-[#6B7280]">
          {token.slice(2, -2)}
        </del>
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      nodes.push(
        <em key={key} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith("http://") || token.startsWith("https://")) {
      nodes.push(
        <a
          key={key}
          href={token}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#1D4ED8] underline decoration-[#93C5FD] underline-offset-2 hover:text-[#1E40AF]"
        >
          {token}
        </a>
      );
    } else if (token.startsWith("@")) {
      nodes.push(
        <span
          key={key}
          className="rounded bg-[#EFF6FF] px-1 py-0.5 font-medium text-[#1D4ED8]"
        >
          {token}
        </span>
      );
    } else if (token.startsWith("#")) {
      const slug = token.slice(1).toLowerCase();
      if (knownChannelSlugs?.has(slug) && onSelectChannelSlug) {
        nodes.push(
          <button
            key={key}
            type="button"
            onClick={() => onSelectChannelSlug(slug)}
            className="inline rounded bg-[#EFF6FF] px-1 py-0.5 font-medium text-[#1D4ED8] transition hover:bg-[#DBEAFE]"
          >
            {token}
          </button>
        );
      } else {
        nodes.push(token);
      }
    } else {
      nodes.push(token);
    }

    lastIndex = TOKEN_REGEX.lastIndex;
    match = TOKEN_REGEX.exec(line);
  }

  if (lastIndex < line.length) {
    nodes.push(line.slice(lastIndex));
  }

  return nodes;
}

export function RichText({
  text,
  knownChannelSlugs,
  onSelectChannelSlug,
}: RichTextProps) {
  const lines = text.split("\n");
  return (
    <div className="whitespace-pre-wrap break-words text-[15px] leading-[1.55] text-[#1F2937]">
      {lines.map((line, i) => (
        <React.Fragment key={i}>
          {renderLine(line, i, knownChannelSlugs, onSelectChannelSlug)}
          {i < lines.length - 1 && "\n"}
        </React.Fragment>
      ))}
    </div>
  );
}
