from pathlib import Path
import hashlib,json,urllib.request
root=Path(__file__).resolve().parent
for asset in json.loads((root/'tts-assets.json').read_text()):
    target=root/asset['file']
    if target.exists() and hashlib.sha256(target.read_bytes()).hexdigest()==asset['sha256']:
        print('Already present:',target.name);continue
    temp=target.with_suffix(target.suffix+'.download')
    urllib.request.urlretrieve(asset['url'],temp)
    if temp.stat().st_size!=asset['bytes'] or hashlib.sha256(temp.read_bytes()).hexdigest()!=asset['sha256']:
        temp.unlink();raise RuntimeError('Asset checksum failed: '+asset['file'])
    temp.replace(target);print('Verified:',target.name)
