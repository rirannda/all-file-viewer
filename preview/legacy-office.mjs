import {readFile} from 'node:fs/promises'

// Reamkit splits 64-bit constants into two words on load. Compute those exact
// pairs at build time so WebView versions without BigInt can also start.
export const legacyOffice = {
  name:'legacy-office',
  setup(build) {
    build.onLoad({filter:/[\\/]reamkit[\\/]dist[\\/]esm[\\/]core[\\/]crypto[\\/]primitives\.js$/},async ({path}) => {
      let n=0
      const contents = (await readFile(path,'utf8'))
        .replace(/Number\((SHA512_K|iv)\[i\] >> 32n & 4294967295n\)/g,'$1[i][0]')
        .replace(/Number\((SHA512_K|iv)\[i\] & 4294967295n\)/g,'$1[i][1]')
        .replace(/\b(\d+)n\b/g, (_,digits) => {
          n++
          const v=BigInt(digits)
          return '['+(v>>32n)+','+(v&0xffffffffn)+']'
        })
      if (n!==96) throw Error('Review reamkit constant layout before upgrading')
      return {contents}
    })
  }
}

// Some Android 9 WebViews produce invalid DEFLATE streams during PDF export.
// Leave the font data and character maps uncompressed in these engines.
export const legacyPdf = {
  name:'legacy-pdf',
  setup(build) {
    build.onLoad({filter:/[\\/]reamkit[\\/]dist[\\/]esm[\\/]pdf[\\/]objects\.js$/},async ({path}) => {
      const code=await readFile(path,'utf8')
      const signature='var deflatedStream = (entries, data) => '
      if (!code.includes(signature)) throw Error('Check reamkit PDF streams')
      return {contents:code.replace(signature,signature+
        "typeof BigInt === 'undefined' ? stream(entries, data) : ")}
    })
  }
}
