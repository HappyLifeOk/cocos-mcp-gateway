'use strict';

const fs = require('fs');
const path = require('path');

const bridgeEntries = new Set([
  'package.json', 'package-lock.json', 'main.js', 'panel', 'server',
  'README.md', 'AGENTS.md', 'QUICK-REF.md', 'doc', 'LICENSE', 'NOTICE', '.gitignore',
]);

function hasEditorBridge(source) {
  const required = [
    'package.json', 'main.js', 'panel/index.js', 'server/editor-bridge.js',
    'server/local-status.js', 'server/tools.js',
  ];
  return required.every(file => fs.existsSync(path.join(source, file)));
}

function copyEditorBridge(source, target) {
  fs.cpSync(source, target, {
    recursive: true,
    force: false,
    errorOnExist: true,
    filter(file) {
      const parts = path.relative(source, file).split(path.sep);
      return !parts[0] || (bridgeEntries.has(parts[0]) && !parts.includes('test'));
    },
  });
}

module.exports = { copyEditorBridge, hasEditorBridge };
