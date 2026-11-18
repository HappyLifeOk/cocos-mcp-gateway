'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { test } = require('node:test');

const root = path.resolve(__dirname, '..');
const scripts = path.join(root, 'scripts');

function temporaryDirectory(t) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cocos-bridge-package-'));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  return temp;
}

test('CLI installer installs a standalone Editor Bridge and preserves existing installations', t => {
  const project = temporaryDirectory(t);
  for (const dir of ['assets', 'settings']) fs.mkdirSync(path.join(project, dir));
  fs.writeFileSync(path.join(project, 'package.json'), JSON.stringify({ creator: { version: '3.8.1' } }));
  const target = path.join(project, 'extensions', 'cc-3-8-x-mcp');
  const installer = path.join(scripts, 'connect-project.js');

  execFileSync(process.execPath, [installer, project, '--dry-run']);
  assert.equal(fs.existsSync(target), false);
  execFileSync(process.execPath, [installer, project]);

  const manifest = require(path.join(target, 'package.json'));
  assert.equal(manifest.name, 'cc-3-8-x-mcp');
  assert.equal(typeof require(path.join(target, manifest.main)).load, 'function');
  assert.equal(fs.existsSync(path.join(target, 'cli')), false);
  assert.equal(fs.existsSync(path.join(target, 'router')), false);

  const { defineTools } = require(path.join(target, 'server', 'tools.js'));
  const names = new Set(defineTools({}).map(tool => tool.name));
  for (const name of ['scene_query_node_tree', 'asset_reimport', 'preview_query_url']) assert.ok(names.has(name));
  for (const name of ['meta_fix', 'prefab_edit']) assert.equal(names.has(name), false);

  const marker = path.join(target, 'existing-project-settings.txt');
  fs.writeFileSync(marker, 'keep');
  const rerun = execFileSync(process.execPath, [installer, project], { encoding: 'utf8' });
  assert.match(rerun, /未覆盖现有扩展/);
  assert.equal(fs.readFileSync(marker, 'utf8'), 'keep');
});

test('sync puts CLI and router only in runtime, even when the development source contains both', t => {
  const temp = temporaryDirectory(t);
  const source = path.join(temp, 'source');
  const destination = path.join(temp, 'gateway');
  fs.cpSync(path.join(root, 'extension'), source, { recursive: true });
  for (const name of ['cli', 'router']) {
    fs.cpSync(path.join(root, 'runtime', name), path.join(source, name), { recursive: true });
  }
  fs.mkdirSync(path.join(source, 'server', 'test'));
  fs.writeFileSync(path.join(source, 'server', 'test', 'probe.js'), '');
  fs.mkdirSync(path.join(destination, 'scripts'), { recursive: true });
  for (const name of ['sync-runtime.js', 'copy-editor-bridge.js']) {
    fs.copyFileSync(path.join(scripts, name), path.join(destination, 'scripts', name));
  }

  const snapshot = path.join(destination, 'extension');
  fs.mkdirSync(path.join(snapshot, 'cli'), { recursive: true });
  fs.mkdirSync(path.join(snapshot, 'router'));
  const sync = path.join(destination, 'scripts', 'sync-runtime.js');
  execFileSync(process.execPath, [sync, source]);

  assert.ok(fs.existsSync(path.join(destination, 'runtime', 'cli', 'bin', 'cocos-mcp-cli.js')));
  assert.ok(fs.existsSync(path.join(destination, 'runtime', 'router', 'bin.js')));
  assert.ok(fs.existsSync(path.join(snapshot, 'server', 'editor-bridge.js')));
  for (const file of ['cli', 'router', 'server/test']) {
    assert.equal(fs.existsSync(path.join(snapshot, file)), false, file);
  }

  fs.rmSync(path.join(source, 'server', 'editor-bridge.js'));
  const invalid = spawnSync(process.execPath, [sync, source], { encoding: 'utf8' });
  assert.notEqual(invalid.status, 0);
  assert.match(invalid.stderr, /Editor Bridge 源码不完整/);
  assert.ok(fs.existsSync(path.join(snapshot, 'server', 'editor-bridge.js')));
});
