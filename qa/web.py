from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from tempfile import TemporaryDirectory
import json,threading,sys,subprocess,shutil,time,os
from pathlib import Path
from fixtures import prepare

target=sys.argv[1]
server_dir=TemporaryDirectory()
site=Path(server_dir.name)
for f in Path('desktop/dist').iterdir(): (site/f.name).symlink_to(f.resolve(),target_is_directory=f.is_dir())
order=prepare(site/'cases')
types=json.loads(Path('types.json').read_text()) if Path('types.json').exists() else {}
(site/'types.json').write_text(json.dumps(types))
shutil.copyfile('qa/probe.js',site/'probe.js')
(site/'runner.html').write_text((site/'index.html').read_text().replace('</body>','<script type="module" src="probe.js"></script></body>'))
complete=threading.Event()
results={}
agent=''
last=time.time()
def info(s):
    print('::notice::'+str(s).replace('\n',' ')[:800],flush=True)
class Server(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kw):super().__init__(*args,directory=site,**kw)
    def log_message(self,*args):pass
    def do_GET(self):
        if self.path!='/completed':return super().do_GET()
        self.send_response(200);self.send_header('Cache-Control','no-store');self.end_headers()
        self.wfile.write(json.dumps(list(results)).encode())
    def do_POST(self):
        global agent,last
        if self.path!='/result':return self.send_error(404)
        data=json.loads(self.rfile.read(min(int(self.headers['Content-Length']),2048)))
        ext,state=data['ext'],data['status']
        last=time.time()
        print(json.dumps(data,ensure_ascii=False),flush=True)
        if ext=='agent':
            agent=data['detail']
            info(agent)
        if ext in order and state in ('pass','fail'):
            results[ext]=data
            if state=='fail': print(ext+' '+data['detail'])
            if len(results)%10==0:print(str(len(results))+' tests complete')
        self.send_response(204);self.end_headers()
        if state in ('complete','error'):complete.set()
with ThreadingHTTPServer(('127.0.0.1',0),Server) as s:
    threading.Thread(target=s.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{s.server_port}/runner.html'
    def ios():
        subprocess.run(['xcrun','simctl','openurl','booted',url+'?v='+str(time.time())],check=True)
    browser=None
    if target=='ios':ios()
    elif target=='firefox':
        profile=Path('/tmp/qa-firefox')
        profile.mkdir(exist_ok=True)
        browser=subprocess.Popen(['firefox','--headless','--no-remote','-profile',str(profile),url])
    else:
        browser=subprocess.Popen([os.environ.get('CHROMIUM','/usr/bin/chromium'),'--headless','--user-data-dir=/tmp/qa-chrome','--no-first-run',url],stderr=subprocess.DEVNULL)
    for attempt in range(2):
        while not complete.wait(2) and time.time()-last < 95: pass
        if complete.is_set() or target!='ios':break
        info('Retry at '+str(len(results))+' completed')
        last=time.time()
        ios()
    if browser:browser.terminate()
    passed=[k for k,v in results.items() if v['status']=='pass']
    failed=[k for k in order if k not in passed]
    Path(target+'.json').write_text(json.dumps({'agent':agent,'results':results,'types':types},indent=2,ensure_ascii=False))
    info(f'{target} {len(passed)}/51. Failed or untested {failed}. Passed {" ".join(passed)}')
    if len(results)!=51:sys.exit(2)
    if failed:sys.exit(1)
