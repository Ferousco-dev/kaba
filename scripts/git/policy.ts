/** The git rules from docs/RULE.md (GIT section), checked by the hooks and by CI. */

const TYPES = ["feat", "fix", "docs", "style", "refactor", "perf", "test", "build", "ci", "chore", "security"];

export function branchProblem(branch: string): string | null {
  if (branch === "main") return "Never commit or push on main. Make a branch: type/what-it-fixes.";
  if (/^(claude|agent|codex|cursor|copilot|devin|arena)[-/]/i.test(branch)) return "Branches are named after the problem, never a tool or agent.";
  const match = /^([a-z]+)\/([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(branch);
  if (!match || !TYPES.includes(match[1] ?? "")) return `Branch names look like type/what-it-fixes. Types: ${TYPES.join(", ")}.`;
  if (branch.length > 50) return "Branch names are at most 50 characters.";
  if (/^(update|wip|changes|stuff|fix|misc)$/.test(match[2] ?? "")) return "Say what the branch fixes, not just that it changes something.";
  return null;
}

const AI_TRAILER = /^(co-authored-by|generated[- ]with|signed-off-by):?.*\b(claude|anthropic|openai|chatgpt|copilot|cursor|codex|devin|gemini|arena|ai assistant)\b/im;
const GENERATED_FOOTER = /generated (with|by) .*(claude|ai\b|copilot|cursor|codex)/i;

export function commitProblem(message: string): string | null {
  const lines = message.split("\n").filter((line) => !line.startsWith("#"));
  const subject = lines[0]?.trim() ?? "";
  if (/^(Merge|Revert) /.test(subject)) return null;
  const match = /^([a-z]+)(\([a-z0-9-]+\))?: (.+)$/.exec(subject);
  if (!match || !TYPES.includes(match[1] ?? "")) return `Commit subjects look like "type: what changed". Types: ${TYPES.join(", ")}.`;
  if (subject.length > 72) return "Commit subjects are at most 72 characters.";
  if (subject.endsWith(".")) return "No full stop at the end of the subject.";
  const body = lines.join("\n");
  if (AI_TRAILER.test(body) || GENERATED_FOOTER.test(body)) return "No AI co-authors or \"Generated with\" footers. The person committing owns the change.";
  return null;
}
