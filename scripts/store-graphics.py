"""Play 스토어용 앱 아이콘(512x512)과 그래픽 이미지(1024x500)를 앱 아이콘(resources/icon-only.png)으로 만든다.
글꼴은 Noto Sans KR(SIL OFL 1.1, fonts-src/). 사용: python scripts/store-graphics.py store-assets
"""
import sys
from PIL import Image, ImageDraw, ImageFont

out = sys.argv[1]
S = 2  # 크게 그린 뒤 줄여 가장자리를 매끄럽게
NAVY, SIGN, INK, PAPER = (29, 59, 110), (255, 212, 0), (17, 17, 17), (247, 244, 236)
SANS = 'fonts-src/NotoSansKR-VF.ttf'


def font(size, weight):
    f = ImageFont.truetype(SANS, size * S)
    try:
        f.set_variation_by_axes([weight])
    except Exception:
        pass
    return f


icon = Image.open('resources/icon-only.png').convert('RGB')
# Play가 모서리를 둥글게 자르므로 바탕을 가득 채운 그대로 쓴다
icon.resize((512, 512), Image.LANCZOS).save(f'{out}/app-icon-512.png')

W, H = 1024 * S, 500 * S
image = Image.new('RGB', (W, H), NAVY)
draw = ImageDraw.Draw(image)
# 왼쪽: 노란 표지판(아이콘의 가운데 부분)
sign = icon.crop((194, 194, 830, 830)).resize((260 * S, 260 * S), Image.LANCZOS)
mask = Image.new('L', sign.size, 0)
ImageDraw.Draw(mask).rounded_rectangle((0, 0, sign.size[0], sign.size[1]), radius=52 * S, fill=255)
image.paste(sign, (96 * S, 120 * S), mask)
# 오른쪽: 이름과 한 줄 설명(가장자리가 잘려도 되게 안쪽에)
draw.text((410 * S, 150 * S), '모두의 편안한여행', font=font(62, 800), fill=PAPER)
draw.text((412 * S, 250 * S), 'AI로 짠 여행 계획을 한곳에서', font=font(32, 500), fill=PAPER)
draw.text((412 * S, 300 * S), '살 것 · 일정 · 준비물 · 알림', font=font(32, 700), fill=SIGN)
image.resize((1024, 500), Image.LANCZOS).save(f'{out}/feature-graphic-1024x500.png')
print('ok')
