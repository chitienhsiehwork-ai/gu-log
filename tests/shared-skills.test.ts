import { lstatSync, readFileSync, readdirSync, readlinkSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(import.meta.dirname, '..');
const CLAUDE_SKILLS = path.join(ROOT, '.claude/skills');
const AGENTS_SKILLS = path.join(ROOT, '.agents/skills');

// 同一個 skill 給 Claude Code（.claude/skills）和 Codex（.agents/skills）各放一份，
// 兩份遲早分岔：這裡要求 .agents 那份是指回 .claude 的相對 symlink，只改一個地方。
// `openspec update` 依工具各自產生的 skill（frontmatter 有 generatedBy）不在此限。
function skillNames(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() || entry.isSymbolicLink())
    .map((entry) => entry.name);
}

function isGenerated(skillDirectory: string): boolean {
  const skill = readFileSync(path.join(skillDirectory, 'SKILL.md'), 'utf8');
  return /^\s*generatedBy:/m.test(skill.split(/^---$/m)[1] ?? '');
}

const shared = skillNames(AGENTS_SKILLS).filter(
  (name) =>
    skillNames(CLAUDE_SKILLS).includes(name) &&
    !isGenerated(path.join(CLAUDE_SKILLS, name)) &&
    !isGenerated(path.join(AGENTS_SKILLS, name))
);

describe('skills shared by Claude Code and Codex', () => {
  it('finds the shared skills', () => {
    expect(shared.length).toBeGreaterThan(0);
  });

  it.each(shared)('.agents/skills/%s is a relative symlink to .claude/skills', (name) => {
    const link = path.join(AGENTS_SKILLS, name);
    expect(lstatSync(link).isSymbolicLink()).toBe(true);
    expect(readlinkSync(link)).toBe(`../../.claude/skills/${name}`);
  });
});
