import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
const port = Number(process.argv[2]);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('Invalid preview port');
await readFile(new URL('../dist/index.js', import.meta.url));
const files = { '/': ['./index.html','text/html; charset=utf-8'], '/demo.js': ['./demo.js','text/javascript; charset=utf-8'], '/sdk.js': ['../dist/index.js','text/javascript; charset=utf-8'] };
createServer(async (req,res) => {
  const path = new URL(req.url,'http://localhost').pathname;
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'none'; object-src 'none'; frame-ancestors 'none'");
  if (req.method !== 'GET' || !Object.hasOwn(files,path)) { res.writeHead(404).end(); return; }
  const [file,type] = files[path];
  try { const body = await readFile(new URL(file,import.meta.url)); res.writeHead(200,{'Content-Type':type}).end(body); }
  catch { if (!res.headersSent) res.writeHead(503); res.end(); }
}).listen(port,'127.0.0.1');
