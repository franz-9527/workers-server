import json
import pathlib
import shutil
import subprocess
import sys
from PIL import Image, ImageDraw

def generate(work):
    # The production media Pillow wheel intentionally omits FreeType.
    # Generate synthetic, non-user images on the build host; inference
    # still uses the unchanged shipped media wheel in CentOS 7.
    from PIL import ImageFont
    import qrcode
    fixtures = work / "fixtures"
    fixtures.mkdir(exist_ok=True)
    records = {}
    for label, filename, value in [
        ("English", "DejaVuSans.ttf", "TEXT SAMPLE"),
        ("Chinese", "NotoSansCJK-Regular.ttc", "壁选师傅"),
    ]:
        img = Image.new("RGB", (512, 512), "white")
        draw = ImageDraw.Draw(img)
        font = ImageFont.truetype(str(work / "fonts" / filename), 48)
        draw.text((48, 100), value, font=font, fill="black")
        records[label] = list(draw.textbbox((48, 100), value, font=font))
        img.save(fixtures / (label + ".jpg"), quality=85)
    Image.new("RGB", (512, 512), (150, 180, 190)).save(fixtures / "plain.jpg", quality=85)
    q = qrcode.QRCode(box_size=8, border=4)
    q.add_data("SYNTHETIC_TEST")
    q.make(fit=True)
    qr = q.make_image(fill_color="black", back_color="white").convert("RGB")
    img = Image.new("RGB", (512, 512), "white")
    img.paste(qr, ((512 - qr.width) // 2, (512 - qr.height) // 2))
    img.save(fixtures / "qr.jpg", quality=85)
    (fixtures / "text-bounds.json").write_text(json.dumps(records))
    for file in fixtures.glob("*.jpg"):
        assert 0 < file.stat().st_size <= 60 * 1024
    print("Generated four synthetic JPEGs on build host")

def verify(work):
    root = work / "check"
    helper = root / "chat/helpers/images/inspect.py"
    job = root / "bxchat-image-fixture"
    job.mkdir(exist_ok=True)
    fixtures = work / "fixtures"
    bounds = json.loads((fixtures / "text-bounds.json").read_text())
    def check(label):
        shutil.copyfile(fixtures / (label + ".jpg"), job / "source")
        result = json.loads(subprocess.check_output(
            [sys.executable, str(helper), "avatar", str(job)], text=True))
        print(label, result)
        return result
    for label in ("English", "Chinese"):
        r = check(label)
        assert r["clear"] and r["text_status"] == "completed" and r["regions"], label
        bbox = bounds[label]
        # Require substantial coverage of the text's known pixel bounding box,
        # not merely a region anywhere in the image.
        mask = Image.new("1", (512, 512))
        draw = ImageDraw.Draw(mask)
        for a, b, c, d in r["regions"]:
            draw.rectangle((a, b, c-1, d-1), fill=1)
        crop = mask.crop(tuple(bbox))
        fraction = sum(bool(v) for v in crop.getdata()) / (crop.width * crop.height)
        print(label, "text bbox coverage", round(fraction, 3))
        assert fraction >= 0.60, label
    r = check("plain")
    assert r["clear"] and r["text_status"] == "completed" and not r["regions"]
    r = check("qr")
    assert not r["clear"] and r["text_status"] == "not_run"

if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "generate":
        generate(pathlib.Path(sys.argv[2]))
    elif len(sys.argv) == 1:
        verify(pathlib.Path("/work"))
    else:
        raise SystemExit("verify-avatar-runtime.py [generate WORK]")
