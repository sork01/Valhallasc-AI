"""SpriteMaker writes cels indented (~36 MB a project): compact the ten saved Tidekin projects, as was done for the
Mothkin ones. Skips nothing silently: a project edited since it was saved stops the run."""
import json, os
from pathlib import Path
total = [0, 0]
for study in json.loads(Path('projects-remodel.json').read_text())['studies']:
    f = Path(f"../../projects/{study['projectId']}.json")
    text = f.read_text(); data = json.loads(text)
    assert data['updatedAt'] == study['updatedAt'], (study['name'], 'edited since')
    tmp = f.with_suffix('.compact.tmp'); tmp.write_text(json.dumps(data, separators=(',', ':'), ensure_ascii=False))
    assert json.loads(tmp.read_text()) == data
    os.replace(tmp, f)
    total[0] += len(text); total[1] += f.stat().st_size
print('compacted, MB', [round(n / 1e6) for n in total])
