import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { findProblems, type SourceFile } from "./rules.ts";

/** Every file git tracks or would add, so ignored files (.dev.vars, dist) are only checked if forced in. */
const tracked = execFileSync("git", ["ls-files", "-co", "--exclude-standard"], { encoding: "utf8" })
  .split("\n")
  .filter((path) => path && /\.(ts|tsx|css|html|json|jsonc|md|sql|example)$|(^|\/)\.(env|dev\.vars)|(^|\/)_headers$/.test(path));

const files: SourceFile[] = tracked.map((path) => ({ path, text: readFileSync(path, "utf8") }));
const forced = execFileSync("git", ["ls-files", "--cached"], { encoding: "utf8" })
  .split("\n")
  .filter((path) => /(^|\/)\.(env|dev\.vars)$/.test(path))
  .map((path) => ({ path, text: "" }));

const problems = findProblems([...files, ...forced]);
for (const p of problems) console.error(`${p.path}:${p.line}  [${p.rule}] ${p.message}`);

if (problems.length > 0) {
  console.error(`\n${problems.length} problem(s). See docs/RULE.md.`);
  process.exit(1);
}
console.log(`check: ${files.length} files clean`);
