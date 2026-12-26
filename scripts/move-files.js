const fs = require('fs');
const path = require('path');

const distPath = path.join(__dirname, '../dist/eva/browser');
const docsPath = path.join(__dirname, '../docs');

try {
  if (!fs.existsSync(distPath)) {
    throw new Error(`Build directory not found: ${distPath}`);
  }

  fs.rmSync(docsPath, { recursive: true, force: true });
  fs.renameSync(distPath, docsPath);
  fs.copyFileSync(path.join(docsPath, 'index.html'), path.join(docsPath, '404.html'));
  fs.writeFileSync(path.join(docsPath, '.nojekyll'), '');
  console.log('GitHub Pages files are ready in docs/.');
} catch (error) {
  console.error('Unable to prepare GitHub Pages files:', error);
  process.exitCode = 1;
}
