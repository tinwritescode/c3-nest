import { beforeAll, expect, test } from 'bun:test';
import { mkdtemp, readFile, readlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { z } from 'zod';

const REPO_ROOT = resolve(import.meta.dir, '../../..');
const SCOPES: ReadonlySet<string> = new Set(['scope:web', 'scope:api', 'scope:shared']);
const TYPES: ReadonlySet<string> = new Set([
  'type:app',
  'type:feature',
  'type:data-access',
  'type:ui',
  'type:util',
]);
const NX_TIMEOUT_MS = 60_000;

const graphSchema = z.object({
  graph: z.object({
    nodes: z.record(
      z.string(),
      z.object({ data: z.object({ root: z.string(), tags: z.array(z.string()) }) }),
    ),
  }),
});

interface Project {
  readonly name: string;
  readonly root: string;
  readonly tags: readonly string[];
}

async function readProjects(): Promise<Project[]> {
  const dir = await mkdtemp(join(tmpdir(), 'c3-graph-'));
  try {
    const file = join(dir, 'graph.json');
    const proc = Bun.spawn([join(REPO_ROOT, 'node_modules/.bin/nx'), 'graph', `--file=${file}`], {
      cwd: REPO_ROOT,
      env: { ...process.env, NX_DAEMON: 'false' },
      stdout: 'ignore',
      stderr: 'inherit',
    });
    expect(await proc.exited).toBe(0);
    const { graph } = graphSchema.parse(JSON.parse(await readFile(file, 'utf8')));
    return Object.entries(graph.nodes).map(([name, { data }]) => ({
      name,
      root: data.root,
      tags: data.tags,
    }));
  } finally {
    await rm(dir, { recursive: true });
  }
}

let projects: Project[];
beforeAll(async () => {
  projects = await readProjects();
}, NX_TIMEOUT_MS);

test('every project has one scope and one type', () => {
  const mistagged = projects.filter(({ tags }) => {
    const scopes = tags.filter((tag) => tag.startsWith('scope:'));
    const types = tags.filter((tag) => tag.startsWith('type:'));
    return !(
      scopes.length === 1 &&
      types.length === 1 &&
      scopes.every((tag) => SCOPES.has(tag)) &&
      types.every((tag) => TYPES.has(tag))
    );
  });
  expect(projects.map(({ name }) => name)).toContain('api');
  expect(mistagged).toEqual([]);
});

test('the root and every app have an AGENTS.md that CLAUDE.md links to', async () => {
  const folders = [
    '.',
    ...projects.map(({ root }) => root).filter((root) => root.startsWith('apps/')),
  ];
  const broken = await Promise.all(
    folders.map(async (folder) => {
      const guide = await readFile(join(REPO_ROOT, folder, 'AGENTS.md'), 'utf8').catch(() => '');
      const link = await readlink(join(REPO_ROOT, folder, 'CLAUDE.md')).catch(() => '');
      return guide && link === 'AGENTS.md' ? [] : [folder];
    }),
  );
  expect(broken.flat()).toEqual([]);
});
