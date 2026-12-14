import type { MessageKind, MessageMetadata } from "@/db/schema";

export interface ParsedComposerResult {
  kind: MessageKind;
  body: string;
  metadata: MessageMetadata | null;
  error?: string;
}

export interface SlashCommandDef {
  command: string;
  usage: string;
  description: string;
  template: string;
}

export const SLASH_COMMANDS: SlashCommandDef[] = [
  {
    command: "/poll",
    usage: '/poll "Question?" "Option 1" "Option 2"',
    description: "Create an interactive live-voting poll card",
    template: '/poll "Question?" "Option A" "Option B" "Option C"',
  },
  {
    command: "/code",
    usage: "/code ts <snippet>",
    description: "Post a syntax-formatted code block with 1-click copy",
    template: "/code ts\n",
  },
  {
    command: "/shrug",
    usage: "/shrug [message]",
    description: "Append ¯\\_(ツ)_/¯ to your message",
    template: "/shrug ",
  },
  {
    command: "/me",
    usage: "/me <status action>",
    description: "Send an italicized third-person action note",
    template: "/me ",
  },
];

function extractQuotedTokens(raw: string): string[] {
  const normalized = raw
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'");
  const tokens: string[] = [];
  const regex = /"([^"]+)"|'([^']+)'/g;
  let match: RegExpExecArray | null = regex.exec(normalized);
  while (match !== null) {
    const val = (match[1] ?? match[2] ?? "").trim();
    if (val) tokens.push(val);
    match = regex.exec(normalized);
  }
  return tokens;
}

export function parseComposerInput(rawInput: string): ParsedComposerResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { kind: "text", body: "", metadata: null, error: "Message cannot be empty." };
  }

  // 1. /poll command
  if (/^\/poll(?:\s|$)/i.test(trimmed)) {
    const rest = trimmed.replace(/^\/poll\s*/i, "").trim();
    let parts = extractQuotedTokens(rest);

    if (parts.length < 3 && rest.includes("|")) {
      parts = rest
        .split("|")
        .map((p) => p.trim().replace(/^["']|["']$/g, ""))
        .filter(Boolean);
    }

    if (parts.length < 3) {
      return {
        kind: "poll",
        body: "",
        metadata: null,
        error: 'Poll syntax: /poll "Question?" "Option 1" "Option 2" (at least 2 options).',
      };
    }

    const question = parts[0].slice(0, 200);
    const options = parts.slice(1, 7).map((opt) => opt.slice(0, 100));
    return {
      kind: "poll",
      body: question,
      metadata: {
        question,
        options,
      },
    };
  }

  // 2. /code command
  if (/^\/code(?:\s|$)/i.test(trimmed)) {
    const rest = trimmed.replace(/^\/code\s*/i, "");
    if (!rest.trim()) {
      return {
        kind: "code",
        body: "",
        metadata: null,
        error: "Code syntax: /code ts const x = 42; (or /code <lang> on first line, code below).",
      };
    }

    const newlineIdx = rest.indexOf("\n");
    let language = "typescript";
    let codeBody = rest;

    if (newlineIdx !== -1) {
      const firstLine = rest.slice(0, newlineIdx).trim();
      const afterNewline = rest.slice(newlineIdx + 1).replace(/^\n+|\n+$/g, "");
      if (/^[a-zA-Z0-9#+-]{1,20}$/.test(firstLine) && afterNewline.length > 0) {
        language = firstLine.toLowerCase();
        codeBody = afterNewline;
      } else {
        codeBody = rest.trim();
      }
    } else {
      const spaceIdx = rest.indexOf(" ");
      if (spaceIdx !== -1) {
        const maybeLang = rest.slice(0, spaceIdx).trim();
        const maybeCode = rest.slice(spaceIdx + 1).trim();
        if (/^[a-zA-Z0-9#+-]{1,16}$/.test(maybeLang) && maybeCode.length > 0) {
          language = maybeLang.toLowerCase();
          codeBody = maybeCode;
        }
      }
    }

    return {
      kind: "code",
      body: codeBody,
      metadata: { language },
    };
  }

  // 3. Fenced code block ```lang ... ```
  const fenced = trimmed.match(/^```([a-zA-Z0-9#+-]*)\n([\s\S]+?)\n?```$/);
  if (fenced) {
    const language = (fenced[1] || "typescript").toLowerCase();
    const codeBody = fenced[2].replace(/\n+$/, "");
    return {
      kind: "code",
      body: codeBody,
      metadata: { language },
    };
  }

  // 4. /shrug
  if (/^\/shrug(?:\s|$)/i.test(trimmed)) {
    const rest = trimmed.replace(/^\/shrug\s*/i, "").trim();
    const shrug = "¯\\_(ツ)_/¯";
    return {
      kind: "text",
      body: rest ? `${rest} ${shrug}` : shrug,
      metadata: null,
    };
  }

  // 5. /me
  if (/^\/me(?:\s|$)/i.test(trimmed)) {
    const action = trimmed.replace(/^\/me\s*/i, "").trim();
    if (!action) {
      return {
        kind: "text",
        body: "",
        metadata: null,
        error: "Usage: /me is testing adaptive cursor sync",
      };
    }
    return {
      kind: "text",
      body: action,
      metadata: { isAction: true },
    };
  }

  return {
    kind: "text",
    body: trimmed,
    metadata: null,
  };
}
