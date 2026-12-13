importScripts('sql-wasm.js')
let db,names
self.onmessage=async({data:{buffer,index}})=>{
  try{
    if(buffer){
      const SQL=await initSqlJs({locateFile:()=>new URL('sql-wasm.wasm',location.href).href})
      db=new SQL.Database(new Uint8Array(buffer))
      db.exec('PRAGMA query_only=ON; PRAGMA trusted_schema=OFF')
      names=db.exec("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name LIMIT 500")[0]?.values.flat()
      if(!names?.length)throw Error()
    }
    const stmt=db.prepare('SELECT * FROM "'+names[index].replaceAll('"','""')+'" LIMIT 1000')
    const headers=stmt.getColumnNames().slice(0,64)
    const rows=[]
    let left=1000000
    while(left>0&&rows.length*headers.length<16000&&stmt.step()){
      rows.push(stmt.get().slice(0,64).map(v=>{
        const text=v instanceof Uint8Array?'BLOB ('+v.length+' B)':String(v).slice(0,2048)
        left-=text.length
        return text
      }))
    }
    stmt.free()
    self.postMessage({names,index,headers,rows})
  }catch{self.postMessage({error:'読み取れるテーブルがありません。'})}
}
