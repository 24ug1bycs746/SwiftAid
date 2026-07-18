const fs = require('fs');
const path = require('path');

const filesToExport = [
  'setup_database.sql',
  'server/.env',
  'server/package.json',
  'server/index.js',
  'server/init_db.js',
  'package.json',
  'src/main.jsx',
  'src/App.jsx'
];

let output = '# SwiftAid Complete Source Code\n\n';
output += 'This document contains all the major code files used in the SwiftAid project.\n\n';

for (const file of filesToExport) {
  try {
    const filePath = path.join(__dirname, file);
    if (fs.existsSync(filePath)) {
      const content = fs.readFileSync(filePath, 'utf8');
      const ext = path.extname(file).substring(1);
      const language = ext === 'jsx' ? 'jsx' : ext === 'js' ? 'javascript' : ext;
      
      output += `## ${file}\n`;
      output += '```' + (language || 'text') + '\n';
      output += content;
      output += '\n```\n\n';
    }
  } catch (err) {
    console.error(`Could not read ${file}:`, err);
  }
}

const outputPath = path.join(__dirname, 'swiftaid_source_code.md');
fs.writeFileSync(outputPath, output);
console.log('Source code exported to:', outputPath);
