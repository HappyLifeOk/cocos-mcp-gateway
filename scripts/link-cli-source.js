#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');

const runtime = path.resolve(__dirname, '..', 'runtime');
const link = path.join(runtime, '.cli-source');

function fail(message) {
  process.stderr.write(`Error: ${message}\n`);
  process.exit(1);
}

const [arg, ...rest] = process.argv.slice(2);
if (!arg || rest.length || (arg.startsWith('--') && arg !== '--unlink')) {
  fail('用法: node scripts/link-cli-source.js <cc-3-8-x-mcp 源码目录> | --unlink');
}

const existing = fs.lstatSync(link, { throwIfNoEntry: false });
if (existing && !existing.isSymbolicLink()) fail(`CLI 源码路径已有普通文件或目录: ${link}`);

if (arg === '--unlink') {
  if (existing) fs.unlinkSync(link);
  process.stdout.write('已使用 Gateway 随包 CLI。\n');
  process.exit(0);
}

const directory = path.resolve(arg, 'cli');
for (const file of ['src/index.js', 'src/cli/main.js']) {
  if (!fs.existsSync(path.join(directory, file))) fail(`扩展源码缺少 cli/${file}: ${arg}`);
}
const source = fs.realpathSync(directory);
const pending = path.join(runtime, `.cli-source-${randomUUID()}`);
fs.symlinkSync(source, pending, process.platform === 'win32' ? 'junction' : 'dir');
try {
  fs.renameSync(pending, link);
} finally {
  fs.rmSync(pending, { force: true });
}
process.stdout.write(`已关联 CLI 源码:\n  ${source}\n`);
