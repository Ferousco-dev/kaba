import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { branchProblem, commitProblem } from "./policy.ts";

/** Called by .githooks. Stops a commit or push that breaks the GIT rules, then runs the checks. */
const [hook, arg] = process.argv.slice(2);

function fail(message: string): never {
  console.error(`\n${message}\nSee docs/RULE.md (GIT). Never skip hooks with --no-verify.\n`);
  process.exit(1);
}

function run(command: string, args: string[]): void {
  try {
    execFileSync(command, args, { stdio: "inherit" });
  } catch {
    fail(`${command} ${args.join(" ")} failed. Fix it before pushing.`);
  }
}

if (hook === "commit-msg" && arg) {
  // symbolic-ref works before the first commit too (rev-parse HEAD fails there).
  const branch = execFileSync("git", ["symbolic-ref", "--short", "HEAD"], { encoding: "utf8" }).trim();
  const problem = branchProblem(branch) ?? commitProblem(readFileSync(arg, "utf8"));
  if (problem) fail(problem);
}

if (hook === "pre-push") {
  const updates = readFileSync(0, "utf8").trim().split("\n").filter(Boolean);
  for (const line of updates) {
    const remoteRef = line.split(" ")[2] ?? "";
    const branch = remoteRef.replace("refs/heads/", "");
    const problem = branchProblem(branch);
    if (problem) fail(problem);
  }
  run("npm", ["run", "check"]);
  run("npm", ["test"]);
}
