"""Generate the local, georeferenced hillshade used on categorical desktop maps.
Source and credit in public/terrain.txt. Web Mercator bounds are XYZ tile edges.
"""
from pathlib import Path
from urllib.request import urlopen
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from scipy.ndimage import gaussian_filter
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / '.scratch' / 'terrain'
CACHE.mkdir(exist_ok=True, parents=True)

def height(xy):
    x,y = xy
    path = CACHE / f'{x}-{y}.png'
    if not path.exists():
        url = f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/9/{x}/{y}.png'
        with urlopen(url,timeout=45) as src:
            path.write_bytes(src.read())
    a = np.array(Image.open(path),dtype=np.float64)
    return a[:,:,0]*256+a[:,:,1]+a[:,:,2]/256-32768

if __name__ == '__main__':
    with ThreadPoolExecutor(max_workers=4) as workers:
        tiles = list(workers.map(height,[(x,y) for y in range(218,225) for x in range(426,430)]))
    z = np.maximum(0,np.block([tiles[i:i+4] for i in range(0,len(tiles),4)]))
    # Northwest illumination at several terrain frequencies. Keep plains neutral.
    def light(sigma):
        dy,dx = np.gradient(gaussian_filter(z,sigma),280)
        return (dy+dx)*0.7071
    model = .78*light(.65) + .94*light(2.1) + 1.45*light(7.8)
    shade = (127.5+121*np.tanh(model*2.45)).astype('uint8')
    Image.fromarray(shade).save(ROOT / 'public' / 'terrain.webp',quality=87,method=6)
    print(z.shape, z.max(), shade.min(), shade.max())
