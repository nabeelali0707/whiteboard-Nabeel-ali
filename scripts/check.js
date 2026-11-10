// Syntax-checks the browser scripts concatenated in load order (they share one global scope), then server.js.
const fs = require('fs'), vm = require('vm');
const files = ['icons', 'figures', 'engine', 'layout', 'timeline', 'lint', 'decider', 'tutor', 'sample', 'player', 'verify', 'providers', 'smart', 'prep', 'generate', 'quiz', 'export'];
try {
  new vm.Script(files.map(f => fs.readFileSync(`src/${f}.js`, 'utf8')).join('\n'), {filename: 'bundle'});
  new vm.Script(`(function(require){${fs.readFileSync('server.js', 'utf8')}\n})`, {filename: 'server.js'});
  console.log('syntax ok');
} catch (e) { console.error(e.message); process.exit(1); }
