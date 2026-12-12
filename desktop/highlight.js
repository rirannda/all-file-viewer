import hljs from 'highlight.js/lib/common'
import dart from 'highlight.js/lib/languages/dart'
import swift from 'highlight.js/lib/languages/swift'
import powershell from 'highlight.js/lib/languages/powershell'
import kotlin from 'highlight.js/lib/languages/kotlin'
import lua from 'highlight.js/lib/languages/lua'
import latex from 'highlight.js/lib/languages/latex'
import gradle from 'highlight.js/lib/languages/gradle'
import batch from 'highlight.js/lib/languages/dos'
import r from 'highlight.js/lib/languages/r'
const typ=()=>({contains:[hljs.C_LINE_COMMENT_MODE,hljs.C_BLOCK_COMMENT_MODE,hljs.QUOTE_STRING_MODE,
  {scope:'keyword',begin:/#[\w-]+/},{scope:'section',begin:/^=+\s.*$/m},
  {scope:'symbol',begin:/\$/,end:/\$/},hljs.NUMBER_MODE]})
for(const [k,v] of Object.entries({dart,swift,powershell,kotlin,lua,latex,gradle,batch,r,typ}))hljs.registerLanguage(k,v)
const aliases={jsx:'javascript',mjs:'javascript',tsx:'typescript',ts:'typescript',vue:'xml',svg:'xml',htm:'xml',xhtml:'xml',html:'xml',kml:'xml',gpx:'xml',xsd:'xml',h:'c',cc:'cpp',hpp:'cpp',kts:'kotlin',kt:'kotlin',ps1:'powershell',bat:'batch',zsh:'bash',sh:'bash',tex:'latex',md:'markdown',mkd:'markdown',patch:'diff',properties:'ini',cfg:'ini',env:'ini',conf:'ini',jsonl:'json',ndjson:'json',scss:'css',rs:'rust',py:'python',rb:'ruby',pl:'perl'}
self.onmessage=({data:{ext,source}})=>{
  const language=Object.hasOwn(aliases,ext)?aliases[ext]:ext
  try{self.postMessage(hljs.getLanguage(language)?hljs.highlight(source,{language,ignoreIllegals:true}).value:'')}
  catch{self.postMessage('')}
}
