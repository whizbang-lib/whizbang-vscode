#!/usr/bin/env node
// Keeps the extension's type definitions aligned with the VS Code it declares it supports.
//
// - @types/vscode must describe exactly the minimum VS Code in engines.vscode. Newer types would let the code
//   call APIs that the oldest supported VS Code does not have (and vsce refuses to package when they are newer).
// - @types/node must be the Node major that this minimum VS Code's Electron runs, for the same reason.
//
// To support a newer VS Code, raise engines.vscode and @types/vscode together, add the new minimum to
// VSCODE_NODE_MAJOR below (the Node major of that release's Electron, from its release notes), and move
// @types/node to that major. Dependabot ignores both packages for this reason (.github/dependabot.yml).
import { readFileSync } from 'node:fs';

// Minimum VS Code (major.minor) -> the Node major its Electron runs.
const VSCODE_NODE_MAJOR = {
  '1.91': 20, // Electron 29
};

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const lock = readFileSync(new URL('../pnpm-lock.yaml', import.meta.url), 'utf8');

const problems = [];
const majorMinor = (v) => v.replace(/^[\^~>=v ]+/, '').split('.').slice(0, 2).join('.');
const lockedVersion = (name) => {
  const m = lock.match(new RegExp(`'${name.replace('/', '\\/')}':\\s*\\n\\s*specifier: [^\\n]+\\n\\s*version: ([0-9][^\\s(]*)`));
  return m ? m[1] : undefined;
};

const engine = pkg.engines?.vscode;
const typesVscode = pkg.devDependencies?.['@types/vscode'];
const typesNode = pkg.devDependencies?.['@types/node'];
if (!engine || !typesVscode || !typesNode) {
  problems.push('package.json must declare engines.vscode, @types/vscode and @types/node.');
} else {
  const minimum = majorMinor(engine);

  if (!/^~?\d+\.\d+\.\d+$/.test(typesVscode) || majorMinor(typesVscode) !== minimum) {
    problems.push(`@types/vscode is "${typesVscode}"; it must be "~${engine.replace(/^\^/, '')}" to match engines.vscode "${engine}".`);
  }
  const lockedVscode = lockedVersion('@types/vscode');
  if (!lockedVscode || majorMinor(lockedVscode) !== minimum) {
    problems.push(`pnpm-lock.yaml resolves @types/vscode to ${lockedVscode ?? 'nothing'}, not ${minimum}.x.`);
  }

  const nodeMajor = VSCODE_NODE_MAJOR[minimum];
  if (nodeMajor === undefined) {
    problems.push(`No Node major is recorded for VS Code ${minimum}: add it to VSCODE_NODE_MAJOR in scripts/check-vscode-alignment.mjs.`);
  } else {
    const lockedNode = lockedVersion('@types/node');
    if (!new RegExp(`^\\^?~?${nodeMajor}\\.`).test(typesNode) || !lockedNode?.startsWith(`${nodeMajor}.`)) {
      problems.push(`@types/node is "${typesNode}" (resolved ${lockedNode ?? 'nothing'}); VS Code ${minimum} runs Node ${nodeMajor}, so it must be ^${nodeMajor}.`);
    }
  }
}

if (problems.length > 0) {
  for (const p of problems) console.error(`::error::${p}`);
  process.exit(1);
}
console.log(`Type definitions match VS Code ${majorMinor(engine)} (Node ${VSCODE_NODE_MAJOR[majorMinor(engine)]}).`);
