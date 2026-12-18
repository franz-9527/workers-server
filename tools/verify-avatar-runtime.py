import json, pathlib, subprocess, sys, os
from PIL import Image, ImageDraw, ImageFont
import zxingcpp
root=pathlib.Path('/work/check')
helper=root/'chat/helpers/images/inspect.py'
job=root/'bxchat-image-fixture'
job.mkdir(exist_ok=True)
def check(image):
    image.save(job/'source',format='JPEG',quality=85)
    result=json.loads(subprocess.check_output([sys.executable,str(helper),'avatar',str(job)],text=True))
    print(result)
    return result
for label, font_path, value in [('English','/work/fonts/DejaVuSans.ttf','TEXT SAMPLE'),('Chinese','/work/fonts/NotoSansCJK-Regular.ttc','壁选师傅')]:
    img=Image.new('RGB',(512,512),'white')
    d=ImageDraw.Draw(img); f=ImageFont.truetype(font_path,48)
    d.text((48,100),value,font=f,fill='black')
    bbox=d.textbbox((48,100),value,font=f)
    r=check(img)
    assert r['clear'] and r['text_status']=='completed' and r['regions'],label
    assert any(a<bbox[2] and c>bbox[0] and b<bbox[3] and e>bbox[1] for a,b,c,e in r['regions']),label
r=check(Image.new('RGB',(512,512),(150,180,190)))
assert r['clear'] and r['text_status']=='completed' and not r['regions']
sys.path.insert(0,str(root/'chat/bin/current/avatar-text/site-packages'))
import numpy as np
qr=zxingcpp.write_barcode(zxingcpp.BarcodeFormat.QRCode,'SYNTHETIC_TEST',240,240)
q=Image.fromarray(np.asarray(qr)).convert('RGB')
img=Image.new('RGB',(512,512),'white'); img.paste(q,((512-q.width)//2,(512-q.height)//2))
r=check(img)
assert not r['clear'] and r['text_status']=='not_run'
