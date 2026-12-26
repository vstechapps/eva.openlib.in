const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

module.exports = function loadTypeScriptModule(relativePath, overrides = {}) {
  const sourcePath = path.resolve(__dirname, relativePath);
  const source = fs.readFileSync(sourcePath, 'utf8');
  const output = ts.transpileModule(source, {
    compilerOptions: {
      experimentalDecorators: true,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const loadedModule = { exports: {} };
  const resolve = (specifier) => (
    Object.prototype.hasOwnProperty.call(overrides, specifier)
      ? overrides[specifier]
      : require(specifier)
  );
  new Function('exports', 'require', 'module', output)(loadedModule.exports, resolve, loadedModule);
  return loadedModule.exports;
};
