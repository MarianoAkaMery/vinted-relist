"""Package an explicit set of source and runtime files after npm test."""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
import json
import os
import re
import subprocess

os.chdir(Path(__file__).resolve().parents[1])
dist = Path('dist')
manifest = json.loads((dist / 'manifest.json').read_text(encoding='utf-8'))
version = manifest['version']
if not re.fullmatch(r'\d+\.\d+\.\d+', version) or version != json.loads(Path('package.json').read_text())['version']:
    raise SystemExit('Version mismatch')
if Path('manifest.json').read_bytes() != (dist / 'manifest.json').read_bytes():
    raise SystemExit('Run npm test before packaging')

runtime = ['manifest.json', 'popup.html', 'styles/popup.css', 'art/armadio.png',
           'popup/main.js', 'components/dom.js', 'live/worker.js', 'live/domain.js',
           'live/log.js', 'vinted.js', *manifest['icons'].values()]
sources = ['LICENSE', 'README.md', 'PRIVACY.md', 'manifest.json', 'package.json',
           'build.mjs', 'tsconfig.json', '.gitignore', '.github/workflows/ci.yml',
           'docs/TESTS.md', 'docs/armadio.png', 'scripts/art.mjs', 'scripts/release.py',
           'scripts/browser-ci.mjs']
for pattern in ('src/**/*.ts', 'src/**/*.css', 'pages/*.html', 'tests/*.mjs'):
    sources.extend(p.as_posix() for p in Path('.').glob(pattern))

def package(label, entries):
    target = Path('releases') / f'ReList-{label}-{version}.zip'
    target.parent.mkdir(exist_ok=True)
    with ZipFile(target, 'w') as archive:
        for name, path in sorted(entries.items()):
            if path.is_symlink() or not path.resolve().is_relative_to(Path.cwd()):
                raise ValueError(f'Unexpected file {path}')
            info = ZipInfo(name, (2026, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info, path.read_bytes(), compress_type=ZIP_DEFLATED, compresslevel=9)
    with ZipFile(target) as archive:
        if archive.testzip() or set(archive.namelist()) != set(entries):
            raise ValueError(f'Invalid archive {target}')
    print(target)

for name in runtime:
    if name.endswith('.js'):
        subprocess.run(['node', '--check', str(dist / name)], check=True)
        for relative in re.findall(r"^import .*? from ['\"](.+?)['\"]", (dist / name).read_text(encoding='utf-8'), re.M):
            dependency = (dist / name).parent / relative
            if dependency.resolve().relative_to(dist.resolve()).as_posix() not in runtime:
                raise ValueError(f'Missing dependency {dependency}')
package('Chrome', {**{name: dist / name for name in runtime}, 'LICENSE': Path('LICENSE')})
package('GitHub', {name: Path(name) for name in sources})
