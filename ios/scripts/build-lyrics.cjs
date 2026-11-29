const path=require('node:path'),{createRequire}=require('node:module');
const root=path.resolve(__dirname,'../..');const projectRequire=createRequire(path.join(root,'macos/package.json'));const esbuild=projectRequire('esbuild');
esbuild.buildSync({entryPoints:[path.join(root,'ios/LyricsSource/lyrics.js')],outfile:path.join(root,'ios/Resources/Lyrics/engine.js'),nodePaths:[path.join(root,'macos/node_modules')],bundle:true,minify:true,format:'iife',platform:'browser',target:'safari17',legalComments:'linked',define:{'import.meta.env.DEV':'false','process.env.NODE_ENV':'"production"'}});
