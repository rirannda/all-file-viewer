from pathlib import Path
import sys,json

for name in sys.argv[1:]:
    doc=json.loads(Path(name).read_text())
    cases=doc['results']
    failed=[k for k,d in cases.items() if d['status']!='pass']
    print('::notice::'+Path(name).stem+' '+str(len(cases)-len(failed))+'/'+str(len(cases))+' failed '+str(failed)+' '+doc['agent'])
    print('::notice::'+' '.join(k+': '+d['detail'].replace('\n',' ')[:51] for k,d in cases.items() if k in ('wbmp','heic','heif','ts') or k in failed))
