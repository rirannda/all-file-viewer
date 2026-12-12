function receiveInput() {
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('timeout')),30000)
    function receive(e) {
      if(e.source!==parent || e.origin!==location.origin || !(e.data instanceof ArrayBuffer))return
      clearTimeout(timer)
      window.removeEventListener('message',receive)
      resolve(e.data)
    }
    window.addEventListener('message',receive)
    parent.postMessage('cad-input',location.origin)
  })
}
