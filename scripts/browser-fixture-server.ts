import {execFileSync} from 'node:child_process';
import {mkdirSync,readFileSync,rmSync} from 'node:fs';
import {createServer} from 'node:http';
import {basename} from 'node:path';
import {randomUUID} from 'node:crypto';

/** Node owns Playwright and HTTP; Bun remains the project's browser bundler. */
export async function browserFixtureServer(entrypoint:string){
 mkdirSync('.cache/browser-fixtures',{recursive:true});
 // Parallel suites may build the same fixture. Never read another build's partial file.
 const output=`.cache/browser-fixtures/${basename(entrypoint,'.ts')}-${randomUUID()}.js`;
 let bundle: string;
 try {
  execFileSync('bun',['build',entrypoint,'--target','browser','--outfile',output],{windowsHide:true,stdio:'pipe',timeout:60000});
  bundle=readFileSync(output,'utf8');
 } finally {
  rmSync(output,{force:true});
 }
 const server=createServer((request,response)=>{
  const script=new URL(request.url??'/', 'http://localhost').pathname==='/fixture.js';
  response.setHeader('Content-Type',script?'application/javascript':'text/html');
  response.end(script?bundle:'<html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0"><script type="module" src="/fixture.js"></script></body></html>');
 });
 await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 return {port:(server.address() as {port:number}).port,stop:()=>new Promise<void>((resolve,reject)=>{server.close(e=>e?reject(e):resolve());server.closeAllConnections();})};
}

export async function browserMultiFixtureServer(
  jsRoutes: Record<string, string>,
  htmlRoutes: Record<string, string> = {},
) {
  mkdirSync('.cache/browser-fixtures', { recursive: true });
  const bundles = new Map<string, string>();
  for (const [route, entrypoint] of Object.entries(jsRoutes)) {
    const output = `.cache/browser-fixtures/${basename(entrypoint, '.ts')}-${randomUUID()}.js`;
    try {
      execFileSync('bun', ['build', entrypoint, '--target', 'browser', '--outfile', output], { windowsHide: true, stdio: 'pipe', timeout: 60000 });
      bundles.set(route, readFileSync(output, 'utf8'));
    } finally {
      rmSync(output, { force: true });
    }
  }
  const defaultHtml = '<html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0"><script type="module" src="/fixture.js"></script></body></html>';
  const server = createServer((request, response) => {
    const pathname = new URL(request.url ?? '/', 'http://localhost').pathname;
    const js = bundles.get(pathname);
    if (js !== undefined) {
      response.setHeader('Content-Type', 'application/javascript');
      response.end(js);
      return;
    }
    response.setHeader('Content-Type', 'text/html');
    response.end(htmlRoutes[pathname] ?? defaultHtml);
  });
  await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  return {
    port: (server.address() as { port: number }).port,
    stop: () => new Promise<void>((resolve, reject) => { server.close(e => e ? reject(e) : resolve()); server.closeAllConnections(); }),
  };
}
