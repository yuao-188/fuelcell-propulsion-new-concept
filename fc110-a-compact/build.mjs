import { build } from 'vite'
import react from '@vitejs/plugin-react'
import { copyFile,writeFile,readFile,mkdir } from 'node:fs/promises'
import { join,resolve } from 'node:path'
const root=import.meta.dirname
const dist=resolve(root,'../dist-fc110-compact')
const output=process.env.STANDALONE_PATH
await build({configFile:false,root,base:'./',publicDir:false,plugins:[react()],build:{outDir:dist,emptyOutDir:true,assetsInlineLimit:0,rolldownOptions:{input:join(root,'index.source.html'),output:{codeSplitting:false}}}})
const html=await readFile(join(dist,'index.source.html'),'utf8')
const file=(s)=>s.match(/(?:src|href)="\.\/(assets\/[^"]+)"/)?.[1]
const entry=file(html.match(/<script [^>]*><\/script>/)[0]),style=file(html.match(/<link [^>]*stylesheet[^>]*>/)[0])
for(const asset of [entry,style])await copyFile(join(dist,asset),join(root,asset))
await writeFile(join(root,'index.html'),html)
await copyFile(join(root,'assets/front.glb'),join(dist,'assets/front.glb'))
await writeFile(join(dist,'index.html'),html)
if(output){
 const js=await readFile(join(root,entry),'utf8'),css=await readFile(join(root,style),'utf8'),front=(await readFile(join(root,'assets/front.glb'))).toString('base64')
 const combined=html.replace(/<link [^>]*stylesheet[^>]*>/,()=>'<style>'+css+'</style>').replace(/<script [^>]*><\/script>/,()=>'').replace('</body>',()=>'<script type="application/octet-stream" id="model-data">'+front+'</script><script type="module">'+js.replace(/<\/script/gi,'<\\/script')+'</script></body>')
 await writeFile(output,combined)
}

