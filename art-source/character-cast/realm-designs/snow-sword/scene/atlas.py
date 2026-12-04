"""Translate synchronized front/back walk strips to the game atlas layout."""
import sys
from PIL import Image


def read_cells(path):
    strip = Image.open(path).convert('RGBA')
    if strip.size != (2048, 256):
        raise ValueError(f'Expected a 2048x256 strip, got {strip.size}')
    cells = [strip.crop((256*i,0,256*(i+1),256)) for i in range(8)]
    for cell in cells:
        if not cell.getchannel('A').getbbox() or cell.getpixel((0,0))[3] != 0:
            raise ValueError('Expected transparent margins and a visible figure in each frame')
    return cells


front, back, dest = sys.argv[1:]
front_cells, back_cells = map(read_cells, (front, back))
atlas = Image.new('RGBA',(3072,1792))
for i in range(8):
    for row,cell in enumerate([front_cells[0], front_cells[i], back_cells[i]]):
        atlas.paste(cell, (i*256,row*256))
atlas.save(dest)
