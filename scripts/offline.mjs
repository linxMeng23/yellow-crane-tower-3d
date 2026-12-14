import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

let html = await readFile('dist/index.html', 'utf8');
const script = html.match(/<script\b[^>]*\btype="module"[^>]*\bsrc="(\.\/assets\/[^"]+)"[^>]*><\/script>/);
const style = html.match(/<link\b[^>]*\brel="stylesheet"[^>]*\bhref="(\.\/assets\/[^"]+)"[^>]*>/);
if (!script || !style) throw new Error('Expected a built Vite entry point and stylesheet.');
if (/<link\b[^>]*rel="modulepreload"/.test(html)) throw new Error('The offline build unexpectedly contains an external preload.');
const [js, css] = await Promise.all([readFile(resolve('dist',script[1]),'utf8'),readFile(resolve('dist',style[1]),'utf8')]);
html = html.replace(script[0], () => '<script type="module">'+js.replaceAll(/<\/script/gi, '<\\/script')+'</script>');
html = html.replace(style[0], () => '<style>'+css+'</style>');
const notice = await readFile('THIRD_PARTY_NOTICES.txt','utf8');
html = html.replace('<!doctype html>', () => '<!doctype html>\n<!--\n'+notice.replaceAll('-->','-- >')+'\n-->');
await writeFile(process.argv[2] || '黄鹤楼-离线漫游.html',html,'utf8');
