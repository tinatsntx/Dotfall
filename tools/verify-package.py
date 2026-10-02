from pathlib import Path
import hashlib,json,sys
root=Path(__file__).resolve().parents[1]
manifest=json.loads((root/'FILE_MANIFEST.json').read_text())
failed=[]
for item in manifest['files']:
    p=root/item['path']
    if not p.is_file() or p.stat().st_size!=item['bytes'] or hashlib.sha256(p.read_bytes()).hexdigest()!=item['sha256']:
        failed.append(item['path'])
if failed:
    print('FAILED:',*failed,sep='\n');sys.exit(1)
print('Verified',len(manifest['files']),'files and SHA-256 hashes.')
