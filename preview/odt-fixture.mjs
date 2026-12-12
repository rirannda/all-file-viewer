// Test-only ODF package. No fixture or test code is shipped in the viewer.
import {zipSync,strToU8} from 'fflate'
import {readFileSync} from 'node:fs'

export function fixture(extra='',doctype=''){
  const namespaces=['office','text','style','table','draw','svg','fo'].map(name=>{
    const id={draw:'drawing',fo:'xsl-fo-compatible',svg:'svg-compatible'}[name]||name
    return 'xmlns:'+name+'="urn:oasis:names:tc:opendocument:xmlns:'+id+':1.0"'
  }).join(' ')+' xmlns:xlink="http://www.w3.org/1999/xlink"'
  const content=doctype+`<office:document-content ${namespaces}>
    <office:automatic-styles>
      <style:style style:name="Title" style:family="paragraph" style:parent-style-name="Base">
        <style:text-properties fo:font-weight="bold"/>
        <style:paragraph-properties fo:margin-bottom="12pt"/>
      </style:style>
      <style:style style:name="Next" style:family="paragraph" style:parent-style-name="Title">
        <style:paragraph-properties fo:break-before="page"/>
      </style:style>
      <style:style style:name="Cell" style:family="table-cell">
        <style:table-cell-properties fo:padding="5pt" fo:border="1pt solid #00776e" fo:background-color="#E4F4EF"/>
      </style:style>
      <style:style style:name="Note" style:family="text"><style:text-properties fo:color="#a53800"/></style:style>
    </office:automatic-styles>
    <office:body><office:text>
      <text:h text:style-name="Title" text:outline-level="1">森の家</text:h>
      <text:p>平面図と <text:span text:style-name="Note">写真</text:span><text:line-break/>湖のそばの家</text:p>
      <text:p><draw:frame svg:width="160pt" svg:height="100pt"><draw:image xlink:href="./Pictures/test.png"/></draw:frame></text:p>
      <text:p>間取りと面積</text:p>
      <table:table>
        <table:table-column table:number-columns-repeated="2"/>
        <table:table-header-rows>
          <table:table-row>
            <table:table-cell table:style-name="Cell" table:number-columns-spanned="2"><text:p>面積表</text:p></table:table-cell>
            <table:covered-table-cell/>
          </table:table-row>
        </table:table-header-rows>
        <table:table-row>
          <table:table-cell table:style-name="Cell" table:number-rows-spanned="2"><text:p>室内</text:p></table:table-cell>
          <table:table-cell table:style-name="Cell"><text:p>居間 25 ㎡</text:p></table:table-cell>
        </table:table-row>
        <table:table-row>
          <table:covered-table-cell/>
          <table:table-cell table:style-name="Cell"><text:p>和室 10 ㎡</text:p></table:table-cell>
        </table:table-row>
      </table:table>
      <text:p text:style-name="Next">次のページ</text:p>
      <text:list><text:list-item><text:p>窓</text:p></text:list-item><text:list-item><text:p>玄関</text:p></text:list-item></text:list>
      <text:p><draw:frame><draw:image xlink:href="https://example.invalid/Pictures/test.png"/></draw:frame>以上</text:p>
      ${extra}
    </office:text></office:body>
  </office:document-content>`
  const styles=`<office:document-styles ${namespaces}>
    <office:styles><style:style style:name="Base" style:family="paragraph">
      <style:text-properties fo:color="#00776e" fo:font-size="20pt"/>
    </style:style></office:styles>
    <office:automatic-styles><style:page-layout style:name="A">
      <style:page-layout-properties fo:page-width="15cm" fo:page-height="20cm" fo:margin="1.5cm"/>
    </style:page-layout></office:automatic-styles>
    <office:master-styles><style:master-page style:name="Standard" style:page-layout-name="A">
      <style:footer><text:p>設計資料　<text:page-number>1</text:page-number> / <text:page-count>2</text:page-count></text:p></style:footer>
    </style:master-page></office:master-styles>
  </office:document-styles>`
  return zipSync({
    mimetype:[strToU8('application/vnd.oasis.opendocument.text'),{level:0}],
    'content.xml':strToU8(content),'styles.xml':strToU8(styles),
    'Pictures/test.png':readFileSync(new URL('../samples/images/house.png',import.meta.url))
  })
}
