import { buildSync } from 'esbuild'; import fs from 'fs';
const worker = buildSync({ entryPoints: ['src/pose.worker.js'], bundle: true, minify: true, write: false, format: 'iife', target: 'es2022' }).outputFiles[0].text;
const js = buildSync({ define: { __WORKER__: JSON.stringify(worker) }, entryPoints: ['src/main.js'], bundle: true, minify: true, write: false, format: 'iife', target: 'es2022', legalComments: 'inline' }).outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const font = 'data:font/woff2;base64,' + fs.readFileSync('node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2').toString('base64');
const css = fs.readFileSync('src/style.css', 'utf8').replace('FONT', () => font);
fs.writeFileSync('../virtual-gym.html', fs.readFileSync('src/index.html', 'utf8').replace('CSS', () => css).replace('>JS<', () => '>' + js + '<')); console.log(fs.statSync('../virtual-gym.html').size);
