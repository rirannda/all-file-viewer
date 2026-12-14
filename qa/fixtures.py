from pathlib import Path
from shutil import copyfile
import json
import sys

def prepare(dest):
    dest.mkdir(parents=True,exist_ok=True)
    result={}
    for folder in ('images','video','audio'):
        for f in sorted(Path('samples',folder).iterdir()):
            result[f.suffix[1:]]=(f,folder)
    for ext in ('doc','odt','gpx','mxl','kif','npz','psd','psb','idml','ai'):
        f,=Path('samples').glob('*/*.'+ext)
        result[ext]=(f,'extra')
    for ext in ('py','csv','dxf','glb','pdf','docx','typ'):
        f,=Path('desktop/dist/demo').glob('*.'+ext)
        result[ext]=(f,'demo')
    # Compare the reported formats first, followed by other media and documents.
    order='wbmp heic heif ts'.split()
    order+=sorted(set(result)-set(order))
    assert len(order)==55
    for k in order:
        copyfile(result[k][0],dest/('check.'+k))
    (dest/'manifest.json').write_text(json.dumps({k:result[k][1] for k in order}))
    return order

if __name__=='__main__':
    prepare(Path(sys.argv[1]))
