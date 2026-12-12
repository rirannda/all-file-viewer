import init, {TypstCompilerBuilder} from '@myriaddreamin/typst-ts-web-compiler/pkg/typst_ts_web_compiler.mjs'

self.onmessage = async ({data:{input,fonts,wasm}}) => {
  let ready = false
  try {
    await init({module_or_path:wasm})
    const builder = new TypstCompilerBuilder()
    builder.set_dummy_access_model()
    for (const font of fonts) await builder.add_raw_font(new Uint8Array(font))
    const compiler = await builder.build()
    ready = true
    const source = new TextDecoder('utf-8',{fatal:true}).decode(input)
    compiler.add_source('/main.typ',source)
    const pdf = compiler.compile('/main.typ',null,'pdf',1).result
    self.postMessage({pdf},[pdf.buffer])
  } catch (err) {
    const reason = String(err).match(/message: "([^"\n]{1,120})"/)
    const error = !ready ? 'Typst の起動に失敗しました。最新の Android System WebView が必要です。' :
      'Typst をコンパイルできませんでした。' + (reason ? '\n'+reason[1] : '') +
      '\nUTF-8 の単一ファイルを使用してください。外部画像やパッケージは読み込めません。'
    self.postMessage({error})
  }
}
