"""Pack straight-alpha PNG tiles and verify usable animation bounds."""
import argparse
import json
from pathlib import Path

from PIL import Image, ImageChops

parser = argparse.ArgumentParser()
parser.add_argument('frames', type=Path)
parser.add_argument('output', type=Path)
options = parser.parse_args()
meta = json.loads((options.frames / 'render.json').read_text())
size = meta['tile_px']
tiles = []
bounds = []
for n in range(meta['frame_count']):
    tile = Image.open(options.frames / f'{n:02}.png').convert('RGBA')
    box = tile.getchannel('A').point(lambda px: 255 if px > 24 else 0).getbbox()
    if tile.size != (size, size) or not box or min(box[:2]) <= 0 or max(box[2:]) >= size:
        raise ValueError(f'Empty or clipped frame {n}: {box}')
    tiles.append(tile)
    bounds.append(box)
silhouettes = [frame.getchannel('A').point(lambda px: 255 if px > 127 else 0) for frame in tiles]
changes = [ImageChops.difference(a, b).histogram()[255] for a,b in zip(silhouettes, silhouettes[1:]+silhouettes[:1])]
if min(changes) == 0:
    raise ValueError(f'Repeated silhouette: {changes}')
atlas = Image.new('RGBA', (size * len(tiles), size))
for n, tile in enumerate(tiles):
    atlas.paste(tile, (n*size, 0))
atlas.save(options.output)
print(json.dumps(dict(path=str(options.output), size=atlas.size, bounds=bounds, adjacent_silhouette_changes=changes)))
