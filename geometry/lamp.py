import json
import sys
from pathlib import Path

import sand3d as s3d


def generate_lamp(design):
    diameter = design["shadeMm"]
    total_height = design["heightMm"]
    shade_height = min(round(diameter * 0.35), 68)
    shade_bottom = total_height - shade_height

    s3d.units("mm")
    s3d.facets(96, smooth=True)
    base = s3d.revolve("Base", [(0, 0), (51, 0), (54, 3), (55, 21), (53, 25), (0, 25)])
    trim = s3d.at(s3d.cylinder("Trim", 108, 2), z=4)
    stem = s3d.at(s3d.cylinder("Stem", 23, shade_bottom - 24), z=24)
    shade = s3d.at(s3d.dome("Shade", diameter, shade_height), z=shade_bottom)
    diffuser = s3d.at(s3d.cylinder("Diffuser", diameter - 8, 4), z=shade_bottom - 3)
    lens = s3d.at(s3d.dome("Sensor", 14, 5), x=30, y=-28, z=24)
    return s3d.group("MotionLamp", base, trim, stem, shade, diffuser, lens)


if __name__ == "__main__":
    path = Path(sys.argv[1])
    s3d.export(generate_lamp(json.load(sys.stdin)), str(path))
