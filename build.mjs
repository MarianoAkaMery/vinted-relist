import {generateArt} from './scripts/art.mjs';
// Node 24 supplies the TS transform. Chrome pages use native modules, the isolated
// content script gets a single private closure. No downloaded or runtime code.
import {stripTypeScriptTypes} from 'node:module';
import {readFileSync, writeFileSync, mkdirSync, cpSync, rmSync, readdirSync} from 'node:fs';
import {dirname, join, relative, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
process.chdir(dirname(fileURLToPath(import.meta.url)));
const output = 'dist';
rmSync(output, {recursive:true, force:true});
cpSync('pages',output,{recursive:true});
generateArt(output+'/art');
cpSync('manifest.json',output+'/manifest.json');
cpSync('src/styles',output+'/styles',{recursive:true});
for (const name of readdirSync('src', {recursive:true})) {
  if (!name.endsWith('.ts')) continue;
  const js = stripTypeScriptTypes(readFileSync(join('src',name),'utf8'),{mode:'transform'})
    .replace(/^import ['"][^'"]+\.css['"];?\s*$/gm,'')
    .replace(/from (['"])(\.[^'"]+)\1/g,(_,q,s)=>"from "+q+s+".js"+q);
  const target=join(output,name.slice(0,-3)+'.js');
  mkdirSync(dirname(target),{recursive:true});
  writeFileSync(target,js);
}
// Restricted to the named imports/exports in our live modules. Fail on
// unrecognized syntax instead of silently publishing broken content scripts.
const parts=[], modules=new Map();
function bundle(path) {
  path=resolve(path);
  if(modules.has(path)) return modules.get(path);
  const exports=[];
  const body=readFileSync(path,'utf8')
    .replace(/^import\s*{([^}]+)}\s*from ['"]([^'"]+)['"];?/gm,(_,list,dep)=>
      'const {'+list+'} = '+bundle(resolve(dirname(path),dep))+';')
    .replace(/^export ((?:async )?(?:function|class|const|let)) (\w+)/gm,(_,kind,name)=>{
      exports.push(name);
      return kind+' '+name;
    }).replace(/^export\s*{};?/gm,'');
  if(/^(import|export)\b/m.test(body)) throw new Error('Unsupported syntax in '+path);
  const id='module'+modules.size;
  modules.set(path,id);
  parts.push('// '+relative(output,path).replaceAll('\\','/')+'\nconst '+id+'=(()=>{\n'+body+'\nreturn {'+exports.join(',')+'};\n})();');
  return id;
}
bundle('dist/live/content.js');
const script='(()=>{\n"use strict";\n'+parts.join('\n')+'\n})();\n';
writeFileSync('dist/vinted.js',script);
console.log('Chrome MV3 build ready in dist/');
