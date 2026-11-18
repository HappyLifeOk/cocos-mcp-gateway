'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { test } = require('node:test');

const root = path.resolve(__dirname, '..');

test('terminal CLI and Gateway offline tools share the linked source, with an independent bundled CLI', async t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cocos-cli-source-'));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));

  const runtime = path.join(temp, 'runtime');
  fs.mkdirSync(runtime);
  for (const name of ['cli', 'router']) {
    fs.cpSync(path.join(root, 'runtime', name), path.join(runtime, name), { recursive: true });
  }
  const scripts = path.join(temp, 'scripts');
  fs.mkdirSync(scripts);
  const linkScript = path.join(scripts, 'link-cli-source.js');
  fs.copyFileSync(path.join(root, 'scripts', 'link-cli-source.js'), linkScript);

  const extension = path.join(temp, 'extension worktree');
  const source = path.join(extension, 'cli', 'src');
  fs.mkdirSync(path.join(source, 'cli'), { recursive: true });
  fs.writeFileSync(path.join(source, 'index.js'), "exports.queryPrefab = () => ({ from: 'linked source' });");
  fs.writeFileSync(path.join(source, 'cli', 'main.js'), "exports.main = args => console.log('linked source', ...args);");

  const cli = path.join(runtime, 'cli', 'bin', 'cocos-mcp-cli.js');
  const offline = require(path.join(runtime, 'router', 'src', 'offline-tools.js'));
  const run = (file, ...args) => execFileSync(process.execPath, [file, ...args], { encoding: 'utf8' });

  assert.match(run(cli, '--help'), /CC3 prefab/);
  run(linkScript, extension);
  assert.equal(fs.realpathSync(path.join(runtime, '.cli-source')), fs.realpathSync(path.join(extension, 'cli')));
  assert.equal(run(cli, 'probe').trim(), 'linked source probe');
  const result = await offline.handleOfflineToolCall('prefab_query', { filePath: path.join(temp, 'probe.prefab') });
  assert.deepEqual(JSON.parse(result.content[0].text), { from: 'linked source' });

  fs.rmSync(path.join(source, 'cli', 'main.js'));
  const invalid = spawnSync(process.execPath, [cli, '--help'], { encoding: 'utf8' });
  assert.notEqual(invalid.status, 0);
  assert.match(invalid.stderr, /CLI 源码链接无效/);

  run(linkScript, '--unlink');
  assert.match(run(cli, '--help'), /CC3 prefab/);
  const prefab = path.join(temp, 'bundled-probe.prefab');
  fs.writeFileSync(prefab, JSON.stringify([
    { __type__: 'cc.Prefab', data: { __id__: 1 } },
    { __type__: 'cc.Node', _name: 'Bundled', _children: [], _components: [] },
  ]));
  const bundled = await offline.handleOfflineToolCall('prefab_query', { filePath: prefab });
  assert.equal(JSON.parse(bundled.content[0].text).name, 'Bundled');
});
