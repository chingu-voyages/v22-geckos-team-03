"use client";

import React from "react";
import { cn } from "@/lib/utils";

interface RichTextProps {
  text: string;
  knownChannelSlugs?: Set<string>;
  onSelectChannelSlug?: (slug: string) => void;
  className?: string;
}

const OUTER_TOKEN_REGEX =
  /(`[^`\n]+`|\*\*[^*\n]+\*\*|~~[^~\n]+~~|\*[^*\n]+\*|https?:\/\/[^\s<>()]+|@[a-zA-Z0-9_-]+|#[a-z0-9][a-z0-9-]*)/g;

const NESTED_TOKEN_REGEX =
  /(`[^`\n]+`|https?:\/\/[^\s<>()]+|@[a-zA-Z0-9_-]+|#[a-z0-9][a-z0-9-]*)/g;

function renderAtom(
  token: string,
  key: string,
  knownChannelSlugs?: Set<string>,
  onSelectChannelSlug?: (slug: string) => void
): React.ReactNode {
  if (token.startsWith("`") && token.endsWith("`")) {
    return (
      <code
        key={key}
        className="font-mono-tabular rounded border border-[#E5E7EB] bg-[#F3F4F6] px-1.5 py-0.5 text-[0.84em] font-normal text-[#111827]"
      >
        {token.slice(1, -1)}
      </code>
    );
  }
  if (token.startsWith("http://") || token.startsWith("https://")) {
    return (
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
  }
  if (token.startsWith("@")) {
    return (
      <span
        key={key}
        className="rounded bg-[#EFF6FF] px-1 py-0.5 font-medium text-[#1D4ED8]"
      >
        {token}
      </span>
    );
  }
  if (token.startsWith("#")) {
    const slug = token.slice(1).toLowerCase();
    if (knownChannelSlugs?.has(slug) && onSelectChannelSlug) {
      return (
        <button
          key={key}
          type="button"
          onClick={() => onSelectChannelSlug(slug)}
          className="inline rounded bg-[#EFF6FF] px-1 py-0.5 font-medium text-[#1D4ED8] transition hover:bg-[#DBEAFE]"
        >
          {token}
        </button>
      );
    }
  }
  return token;
}

function renderNested(
  text: string,
  keyPrefix: string,
  knownChannelSlugs?: Set<string>,
  onSelectChannelSlug?: (slug: string) => void
): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  const regex = new RegExp(NESTED_TOKEN_REGEX.source, "g");
  let match: RegExpExecArray | null = regex.exec(text);

  while (match !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    nodes.push(
      renderAtom(
        match[0],
        `${keyPrefix}-${match.index}`,
        knownChannelSlugs,
        onSelectChannelSlug
      )
    );
    lastIndex = regex.lastIndex;
    match = regex.exec(text);
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

function renderLine(
  line: string,
  lineIdx: number,
  knownChannelSlugs?: Set<string>,
  onSelectChannelSlug?: (slug: string) => void
): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  const regex = new RegExp(OUTER_TOKEN_REGEX.source, "g");
  let match: RegExpExecArray | null = regex.exec(line);

  while (match !== null) {
    if (match.index > lastIndex) {
      nodes.push(line.slice(lastIndex, match.index));
    }

    const token = match[0];
    const key = `${lineIdx}-${match.index}`;

    if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push(
        <strong key={key} className="font-semibold text-[#111827]">
          {renderNested(
            token.slice(2, -2),
            `${key}-b`,
            knownChannelSlugs,
            onSelectChannelSlug
          )}
        </strong>
      );
    } else if (token.startsWith("~~") && token.endsWith("~~")) {
      nodes.push(
        <del key={key} className="text-[#6B7280]">
          {renderNested(
            token.slice(2, -2),
            `${key}-s`,
            knownChannelSlugs,
            onSelectChannelSlug
          )}
        </del>
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      nodes.push(
        <em key={key} className="italic">
          {renderNested(
            token.slice(1, -1),
            `${key}-i`,
            knownChannelSlugs,
            onSelectChannelSlug
          )}
        </em>
      );
    } else {
      nodes.push(renderAtom(token, key, knownChannelSlugs, onSelectChannelSlug));
    }

    lastIndex = regex.lastIndex;
    match = regex.exec(line);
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
  className,
}: RichTextProps) {
  const lines = text.split("\n");
  return (
    <div
      className={cn(
        "whitespace-pre-wrap break-words text-[15px] leading-[1.55] text-[#1F2937]",
        className
      )}
    >
      {lines.map((line, i) => (
        <React.Fragment key={i}>
          {renderLine(line, i, knownChannelSlugs, onSelectChannelSlug)}
          {i < lines.length - 1 && "\n"}
        </React.Fragment>
      ))}
    </div>
  );
}
