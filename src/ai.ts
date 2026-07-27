import Groq from "groq-sdk";
import { getApiKey } from "./config.js";

export class MissingApiKeyError extends Error {
  constructor() {
    super(
      "no GROQ_API_KEY found. run `hc config set GROQ_API_KEY=your_key_here` first.\n" +
        "get a free key at https://console.groq.com/keys",
    );
    this.name = "MissingApiKeyError";
  }
}

const MODEL = "deepseek-r1-distill-llama-70b";

const MAX_DIFF_LENGTH = 5000;

export interface GenerateOptoins {
  userMessage: string;
  diff: string;
  conventional: boolean;
  count: number;
}

const BASE_SYSTEM_PROMPT = `You generate professional Git commit messages. The user provides a casual description and the staged git diff. Base your answer primarily on the diff. Return ONLY one commit message—no quotes, markdown, or explanation.

Use Conventional Commits (feat:, fix:, refactor:, docs:, style:, test:, perf:, chore:, build:, ci:). Pick the type from the actual changes, not the user's wording.

Keep it under 72 characters and write in the imperative mood (e.g. "add", "fix", "remove").`;

const CONVENTIONAL_STRICT_ADDENDUM = `\n\nFollow the Conventional Commits spec strictly, including an optional scope in parentheses when it adds clarity (e.g. fix(auth): ...).`;

function buildSystemPrompt(conventional: boolean): string {
  return conventional
    ? BASE_SYSTEM_PROMPT + CONVENTIONAL_STRICT_ADDENDUM
    : BASE_SYSTEM_PROMPT;
}

function buildUserPrompt(userMessage: string, diff: string): string {
  const truncateDiff =
    diff.length > MAX_DIFF_LENGTH
      ? diff.slice(0, MAX_DIFF_LENGTH) + "\n... diff truncated"
      : diff;

  let prompt = `Here's what i did: \n${userMessage}`;

  if (truncateDiff.trim().length > 0) {
    prompt += `\n\nHere's the actual diff for context:\n\`\`\`diff\n${truncateDiff}\n\`\`\``;
  } else {
    prompt += `\n\n(no staged diff available, just work off the description)`;
  }

  return prompt;
}

const CONVENTIONAL_TYPES = [
  "feat",
  "fix",
  "chore",
  "refactor",
  "docs",
  "style",
  "test",
  "perf",
  "build",
  "ci",
];

function cleanMessage(raw: string): string {
  let message = raw
    .trim()
    .replace(/^["'`]+/, "")
    .replace(/["'`]+$/, "")
    .split("\n")[0]
    .trim();

  const typeMatch = message.match(/^(\w+)(\([^)]+\))?\s+(?!:)(.+)/);
  if (typeMatch && CONVENTIONAL_TYPES.includes(typeMatch[1].toLowerCase())) {
    const scope = typeMatch[2] ?? "";
    message = `${typeMatch[1]}${scope}: ${typeMatch[3]}`;
  }

  return message;
}

let client: Groq | null = null;

function getClient(): Groq {
  if (client) return client;

  const apiKey = getApiKey();
  if (!apiKey) {
    throw new MissingApiKeyError();
  }

  client = new Groq({ apiKey });
  return client;
}

export async function generateCommitMessages(
  options: GenerateOptoins,
): Promise<string[]> {
  const { userMessage, diff, conventional, count } = options;
  const groq = getClient();

  const systemPrompt = buildSystemPrompt(conventional);
  const userPrompt = buildUserPrompt(userMessage, diff);

  const requests = Array.from({ length: count }, () =>
    groq.chat.completions.create({
      model: MODEL,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: count > 1 ? 0.9 : 0.7,
      max_completion_tokens: 79,
    }),
  );

  const responses = await Promise.all(requests);
  const messages = responses.map((res) => {
    const content = res.choices[0]?.message?.content ?? "";
    return cleanMessage(content);
  })
  return Array.from(new Set(messages)).filter(Boolean);
}
