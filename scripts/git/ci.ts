import { execFileSync } from "node:child_process";
import { branchProblem, commitProblem } from "./policy.ts";

/** CI repeats the hook rules, since hooks only run on machines that installed them. */
const [branch = "", base = "", head = ""] = process.argv.slice(2);
const problems: string[] = [];

const branchIssue = branchProblem(branch);
if (branchIssue) problems.push(`branch "${branch}": ${branchIssue}`);

const log = execFileSync("git", ["log", "--format=%H%x00%B%x1e", `${base}..${head}`], { encoding: "utf8" });
for (const entry of log.split("\x1e").map((e) => e.trim()).filter(Boolean)) {
  const [sha = "", message = ""] = entry.split("\x00");
  const issue = commitProblem(message);
  if (issue) problems.push(`commit ${sha.slice(0, 7)}: ${issue}`);
}

if (problems.length > 0) {
  for (const p of problems) console.error(p);
  process.exit(1);
}
console.log("branch and commits follow docs/RULE.md");
