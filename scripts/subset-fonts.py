# 글꼴 줄이기: Noto Sans KR(OFL) 가변 글꼴을 이 앱에 필요한 글자로 잘라 woff2로 만든다.
# 가져오는 여행 파일에는 어떤 글자든 올 수 있으므로 화면 글자만이 아니라 넓게 넣는다.
#   아스키, 라틴-1(¥ £ € 등), 문장부호·화살표, 현대 한글 11,172자 전부, 한글 자모, 히라가나·가타카나(역 표지판),
#   한중일 문장부호·전각 문자, 그리고 src/와 samples/에 나오는 모든 글자(한자 포함)
# 여기에 없는 글자(대부분의 한자 등)는 기기 글꼴로 보인다. 인터넷에서 받지 않는다.
# 원본은 fonts-src/에 두고(저장소에 넣지 않음) 결과만 public/fonts/에 둔다.
# 사용법: python scripts/subset-fonts.py   (pip install fonttools brotli)
import pathlib
from fontTools import subset

root = pathlib.Path(__file__).resolve().parent.parent
ranges = [
    (0x20, 0x7E), (0xA0, 0xFF), (0x2010, 0x205E), (0x20A9, 0x20AC), (0x2190, 0x21FF), (0x2460, 0x24FF),
    (0x25A0, 0x25FF), (0x2600, 0x2604), (0x2713, 0x2718), (0x3000, 0x303F), (0x3040, 0x30FF), (0x3130, 0x318F),
    (0xAC00, 0xD7A3), (0xFF01, 0xFF5E), (0xFF61, 0xFF9F),
]
chars = set()
for start, end in ranges:
    chars |= {chr(c) for c in range(start, end + 1)}
for folder in ['src', 'samples']:
    for path in (root / folder).rglob('*'):
        if path.is_file() and path.suffix in {'.js', '.json', '.vue', '.css'}:
            chars |= set(path.read_text(encoding='utf-8'))
chars |= set((root / 'index.html').read_text(encoding='utf-8'))
text = ''.join(sorted(c for c in chars if c.isprintable()))
print(len(text), 'characters')

source = root / 'fonts-src' / 'NotoSansKR-VF.ttf'
target = root / 'public' / 'fonts' / 'NotoSansKR-VF.subset.woff2'
target.parent.mkdir(parents=True, exist_ok=True)
options = subset.Options()
options.flavor = 'woff2'
options.layout_features = ['*']
options.name_IDs = ['*']
options.notdef_outline = True
font = subset.load_font(str(source), options)
subsetter = subset.Subsetter(options)
subsetter.populate(text=text)
subsetter.subset(font)
subset.save_font(font, str(target), options)
print(target.name, target.stat().st_size // 1024, 'KB')
