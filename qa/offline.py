"""Test a saved copy using Chromium's offline network emulation and local files."""
import json, ssl, subprocess, base64, hashlib
import os
from pathlib import Path
import http.server
import tempfile
import threading
from playwright.sync_api import sync_playwright
from fixtures import prepare

class Local(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
    def __init__(self,*args,**kwargs):
        super().__init__(*args,directory='desktop/dist',**kwargs)

with tempfile.TemporaryDirectory() as tmp, http.server.ThreadingHTTPServer(('127.0.0.1',0),Local) as server,sync_playwright() as p:
    cases=Path(tmp)
    prepare(cases)
    key,cert=cases/'key.pem',cases/'cert.pem'
    subprocess.run(['openssl','req','-x509','-newkey','rsa:2048','-days','1','-nodes','-subj','/CN=127.0.0.1','-addext','subjectAltName=IP:127.0.0.1','-keyout',key,'-out',cert],check=True,stderr=subprocess.DEVNULL)
    pub=subprocess.check_output(['openssl','pkey','-in',key,'-pubout','-outform','DER'])
    pin=base64.b64encode(hashlib.sha256(pub).digest()).decode()
    context=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.load_cert_chain(cert,key)
    server.socket=context.wrap_socket(server.socket,server_side=True)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),headless=True,args=['--ignore-certificate-errors-spki-list='+pin])
    page=browser.new_page(viewport={'width':390,'height':790},is_mobile=True,has_touch=True)
    print(browser.version)
    page.goto(f'https://127.0.0.1:{server.server_port}/')
    page.locator('#offline').click(timeout=6000)
    page.get_by_text("オフライン用に保存済み",exact=True).wait_for(timeout=60000)
    page.context.set_offline(True)
    page.reload()
    assert page.evaluate('!navigator.onLine && !!navigator.serviceWorker.controller')
    print('Offline reload OK')
    code=Path('qa/probe.js').read_text()
    code=code[:code.index('  const picker=')]+code[code.index("  if(kind==='images')"):]
    page.evaluate('()=>{'+code.split('async function run()')[0]+'; window.check=check}')
    checks=json.loads((cases/'manifest.json').read_text())
    results={}
    for ext,kind in checks.items():
        page.set_input_files('#picker',cases/('check.'+ext))
        try:
            detail=page.evaluate('([ext,kind])=>check(ext,kind)',[ext,kind])
            results[ext]=True
            print('PASS',ext,detail)
        except Exception as exc:
            results[ext]=False
            print('FAIL',ext,str(exc)[:180])
        page.locator('#brand').click()
        page.wait_for_timeout(100)
    print(sum(results.values()),'of',len(checks),[k for k in checks if not results[k]])
    for label,video,audio in [('avc-aac','libx264','aac'),('mpeg2-mp2','mpeg2video','mp2')]:
        filename=cases/(label+'.ts')
        subprocess.run(['ffmpeg','-v','error','-i','samples/video/sun.ts','-i','samples/audio/notes.wav',
                        '-map','0:v','-map','1:a','-c:v',video,'-g','12','-c:a',audio,
                        '-ar','48000','-f','mpegts',filename],check=True)
        page.set_input_files('#picker',filename)
        detail=page.evaluate("check('ts','video')")
        received=page.locator('video').evaluate('v=>v.webkitAudioDecodedByteCount')
        print(label,detail,'decoded audio bytes',received)
        assert received>0
        page.locator('#brand').click()
        page.wait_for_timeout(100)
    browser.close()
    assert all(results.values())
