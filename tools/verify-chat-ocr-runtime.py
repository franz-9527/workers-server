import hashlib,json,pathlib,re,resource,shutil,subprocess,sys,time,zipfile
from PIL import Image, ImageDraw

MODEL_SHA="da72dc72ca4dc220df0dfde68c1dedc31c58d3e76a25871122e5056227d50092"
KEYS_SHA="d1979e9f794c464c0d2e0b70a7fe14dd978e9dc644c0e71f14158cdf8342af1b"
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def prepare(work,avatar):
    import yaml
    from PIL import ImageFont
    r=work/'recognition'
    data=yaml.safe_load((r/'inference.yml').read_text())
    alphabet=data['PostProcess']['character_dict']
    assert len(alphabet)==18383 and all(isinstance(x,str) and x and '\n' not in x for x in alphabet) and ' ' not in alphabet
    (r/'keys.txt').write_text('\n'.join(alphabet)+'\n')
    assert sha(r/'keys.txt')==KEYS_SHA and sha(r/'recognition.onnx')==MODEL_SHA
    (r/'sha256.json').write_text(json.dumps({'keys.txt':KEYS_SHA,'recognition.onnx':MODEL_SHA},sort_keys=True))
    output=work/'out/avatar-text-runtime.zip'
    shutil.copyfile(avatar,output)
    source_record='Official PP-OCRv5_mobile_rec_onnx Apache-2.0, revision ed152b8b495f84de93cda5709d768548a9127622. Source: https://huggingface.co/PaddlePaddle/PP-OCRv5_mobile_rec_onnx. Recognition SHA256: '+MODEL_SHA+'. Dict SHA256: '+KEYS_SHA+'. Dict extracted from pinned inference.yml PostProcess.character_dict (CTC blank and appended space not included). The existing PaddleOCR Apache license in licenses applies.\n'
    with zipfile.ZipFile(output,'a',compression=zipfile.ZIP_DEFLATED) as z:
        assert not any(n.startswith('site-packages/bixuan_rec/') for n in z.namelist())
        for n in ('keys.txt','recognition.onnx','sha256.json'):z.write(r/n,'site-packages/bixuan_rec/'+n)
        z.writestr('licenses/PP-OCRv5-mobile-rec-SOURCES.txt',source_record)
    f=work/'fixtures'
    cn=ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',44)
    en=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',44)
    samples=[('测试号码 00000000',cn),('WX TEST 1234',en),('墙布宽度 138 厘米',cn),('',cn),('WALL PAPER 48',en),('订单测试 5678',cn),('测试图片',cn),('TEST 2468',en),('施工尺寸 200 厘米',cn)]
    for i,(text,font) in enumerate(samples,1):
        im=Image.new('RGB',(720,190),'white')
        if text:ImageDraw.Draw(im).text((32,45),text,font=font,fill='black')
        im.save(f/str(i),format='JPEG',quality=90)
    (f/'expected.json').write_text(json.dumps([t for t,_ in samples if t],ensure_ascii=False))
def verify(work):
    root=work/'check'
    job=root/'bxchat-image-ocr-fixture';job.mkdir()
    for i in range(1,10):shutil.copyfile(work/'fixtures'/str(i), job/str(i))
    start=time.monotonic()
    p=subprocess.run([sys.executable,str(root/'chat/helpers/images/inspect.py'),'chat-ocr',str(job),'9'],capture_output=True,timeout=5)
    elapsed=time.monotonic()-start
    rss=resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss/1024
    if p.returncode:raise RuntimeError('helper exit '+str(p.returncode))
    out=json.loads((job/'result.json').read_text())
    expected=json.loads((work/'fixtures/expected.json').read_text())
    norm=lambda t:re.sub(r'\s+','',t).upper()
    assert len(out)==len(expected) and list(map(norm,out))==list(map(norm,expected)),(out,expected)
    assert elapsed<=5 and rss<=256,(elapsed,rss)
    summary={'status':'PASS','environment':'glibc 2.17 x86_64 CPython 3.13 network disabled','images':9,'recognized':len(out),'elapsed_seconds':round(elapsed,3),'peak_rss_mib':round(rss,2)}
    print(json.dumps(summary));(work/'out/OCR-VERIFIED.json').write_text(json.dumps(summary))
if __name__=='__main__':
    if sys.argv[1]=='prepare':prepare(pathlib.Path(sys.argv[2]),pathlib.Path(sys.argv[3]))
    elif sys.argv[1]=='verify':verify(pathlib.Path(sys.argv[2]))
    else:raise SystemExit('mode')
