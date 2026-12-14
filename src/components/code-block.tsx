"use client";

import { useState } from "react";
import { Check, Copy, Terminal } from "lucide-react";

interface CodeBlockProps {
  code: string;
  language?: string;
  filename?: string;
}

interface Token {
  type: "plain" | "comment" | "string" | "keyword" | "number" | "fn";
  value: string;
}

const KEYWORDS = new Set([
  "async",
  "await",
  "const",
  "let",
  "var",
  "function",
  "return",
  "export",
  "import",
  "from",
  "if",
  "else",
  "for",
  "while",
  "try",
  "catch",
  "new",
  "type",
  "interface",
  "true",
  "false",
  "null",
  "undefined",
  "SELECT",
  "FROM",
  "WHERE",
  "ORDER",
  "BY",
  "LIMIT",
  "INSERT",
  "INTO",
  "VALUES",
  "UPDATE",
  "SET",
  "CREATE",
  "INDEX",
  "ON",
  "def",
  "class",
  "in",
  "not",
  "and",
  "or",
]);

function tokenizeLine(line: string): Token[] {
  const tokens: Token[] = [];
  const regex =
    /(\/\/.*$|#.*$|`[^`]*`|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null = regex.exec(line);
  while (match !== null) {
    if (match.index > lastIndex) {
      tokens.push({
        type: "plain",
        value: line.slice(lastIndex, match.index),
      });
    }

    const val = match[0];
    if (val.startsWith("//") || val.startsWith("#")) {
      tokens.push({ type: "comment", value: val });
    } else if (
      val.startsWith('"') ||
      val.startsWith("'") ||
      val.startsWith("`")
    ) {
      tokens.push({ type: "string", value: val });
    } else if (/^\d/.test(val)) {
      tokens.push({ type: "number", value: val });
    } else if (KEYWORDS.has(val)) {
      tokens.push({ type: "keyword", value: val });
    } else if (line[regex.lastIndex] === "(") {
      tokens.push({ type: "fn", value: val });
    } else {
      tokens.push({ type: "plain", value: val });
    }

    lastIndex = regex.lastIndex;
    match = regex.exec(line);
  }

  if (lastIndex < line.length) {
    tokens.push({ type: "plain", value: line.slice(lastIndex) });
  }

  return tokens;
}

const TOKEN_CLASSES: Record<Token["type"], string> = {
  plain: "text-[#1F2937]",
  comment: "text-[#6B7280] italic",
  string: "text-[#047857]",
  keyword: "text-[#1D4ED8] font-medium",
  number: "text-[#B45309]",
  fn: "text-[#6D28D9]",
};

export function CodeBlock({
  code,
  language = "typescript",
  filename,
}: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const lines = code.split("\n");

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored silently
    }
  }

  return (
    <div className="mt-1.5 overflow-hidden rounded-xl border border-[#E5E7EB] bg-[#F8FAFC]">
      <div className="flex items-center justify-between border-b border-[#E5E7EB] bg-[#F2F4F7]/80 px-3 py-1.5">
        <div className="flex items-center gap-2 text-[11px] font-medium text-[#4B5563]">
          <Terminal className="h-3.5 w-3.5 text-[#1D4ED8]" />
          <span className="font-mono-tabular uppercase tracking-wider text-[#111827]">
            {language}
          </span>
          {filename && (
            <>
              <span className="text-[#9CA3AF]">·</span>
              <span className="font-mono-tabular text-[#4B5563]">{filename}</span>
            </>
          )}
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] bg-white px-2 py-0.5 text-[11px] font-medium text-[#4B5563] transition hover:border-[#D1D5DB] hover:text-[#111827]"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-[#10B981]" />
              <span className="text-[#047857]">Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <div className="overflow-x-auto px-3 py-2.5">
        <pre className="font-mono-tabular text-[12.5px] leading-[1.6]">
          <code>
            {lines.map((line, idx) => (
              <div key={idx} className="flex min-w-max">
                <span className="mr-4 w-6 shrink-0 select-none text-right text-[#9CA3AF]">
                  {idx + 1}
                </span>
                <span>
                  {line.length === 0
                    ? " "
                    : tokenizeLine(line).map((tok, tIdx) => (
                        <span key={tIdx} className={TOKEN_CLASSES[tok.type]}>
                          {tok.value}
                        </span>
                      ))}
                </span>
              </div>
            ))}
          </code>
        </pre>
      </div>
    </div>
  );
}
