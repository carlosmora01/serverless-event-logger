const fs = require('fs');
const path = require('path');

const srcDir = path.join(__dirname, '..', 'dist-esm');
const destDir = path.join(__dirname, '..', 'dist');

function copyWithMjsExtension(dir, relativePath = '') {
  const items = fs.readdirSync(dir);
  
  for (const item of items) {
    const srcPath = path.join(dir, item);
    const stat = fs.statSync(srcPath);
    
    if (stat.isDirectory()) {
      const destSubDir = path.join(destDir, relativePath, item);
      if (!fs.existsSync(destSubDir)) {
        fs.mkdirSync(destSubDir, { recursive: true });
      }
      copyWithMjsExtension(srcPath, path.join(relativePath, item));
    } else if (item.endsWith('.js')) {
      const mjsName = item.replace(/\.js$/, '.mjs');
      const destPath = path.join(destDir, relativePath, mjsName);
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

copyWithMjsExtension(srcDir);

// Clean up temp directory
fs.rmSync(srcDir, { recursive: true, force: true });

console.log('ESM files copied with .mjs extension');
