import assert from "node:assert/strict";
import { test } from "node:test";
import { branchProblem, commitProblem } from "./policy.ts";

test("branch names follow type/what-it-fixes", () => {
  assert.equal(branchProblem("feat/add-place-sheet"), null);
  assert.equal(branchProblem("fix/expired-pins-showing"), null);
  assert.ok(branchProblem("main"));
  assert.ok(branchProblem("claude/new-stuff"));
  assert.ok(branchProblem("agent-123"));
  assert.ok(branchProblem("feature/thing"));
  assert.ok(branchProblem("fix/update"));
  assert.ok(branchProblem(`feat/${"a".repeat(60)}`));
});

test("commit messages are short, typed and have no AI authors", () => {
  assert.equal(commitProblem("feat: add the place sheet"), null);
  assert.equal(commitProblem("fix(map): hide expired pins\n\nThe poll kept them."), null);
  assert.ok(commitProblem("added stuff"));
  assert.ok(commitProblem("feat: end with a full stop."));
  assert.ok(commitProblem(`feat: ${"x".repeat(80)}`));
  assert.ok(commitProblem("feat: add map\n\nCo-Authored-By: Claude Opus <noreply@anthropic.com>"));
  assert.ok(commitProblem("feat: add map\n\nGenerated with Claude Code"));
});
