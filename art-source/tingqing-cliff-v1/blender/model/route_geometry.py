"""Walkway profiles. Horizontal knots and widths are native navigation/world.json data.

All elevations are metres. Stones are 45 mm above the nominal terrace elevation.
A staircase has an endpoint landing and equally spaced flat-topped treads between knots.
"""
from math import ceil, floor, hypot

STONE_TOP = .045
MAX_RISER = .16

# Each value corresponds to one source route point, in its original ordering.
# Tuples below have a knot inserted only where an approach needs a flat landing.
Z_PROFILES = {
    "gate-gatefork": (0, 0, 0),
    "gatefork-lower-stair": (0, 0, 0, .32),
    "lower-stair-stair-landing": (.32, 1.92, 4, 4, 4),
    "stair-landing-central": (4, 4.32, 5.60, 8, 8),
    "central-hallfront": 8, "hallfront-door-hall-roof": 8,
    "hallfront-food-lane": 8, "food-lane-door-loggia-roof": 8,
    "food-lane-e-plaza": 8, "central-e-plaza": 8, "east-fork-approach": 8,
    "east-bridge-approach": 8, "east-inlet-span": 8, "east-bridge-landing": 8,
    "bamboo-entry-bamboo": 8,
    "east-fork-north": (8, 8, 8, 8.48),
    "east-rise-council-front": (8.48, 9.12, 9.76, 10.40, 11.04, 12.0, 13.12, 14.28, 14.28, 14.28),
    "council-front-landing-council-south": (14.28, 14.28, 15),
    "council-front-landing-council-east-landing": (14.28, 14.28, 14.28, 14.60, 15, 15),
    "council-east-landing-council-east": 15,
    "bamboo-bamboo-aisle": 8,
    "bamboo-aisle-door-bamboo-1": 8, "bamboo-aisle-door-bamboo-2": 8,
    "bamboo-aisle-door-bamboo-3": 8, "bamboo-door-bamboo-4": 8, "bamboo-door-bamboo-5": 8,
    "upper-court-door-elder-w": 24, "upper-court-door-master": 24,
    "upper-court-upper-east": 24, "upper-east-door-elder-e": 24,
    "upper-east-ridge": (24, 22.88, 21.12, 19.04, 16.4),
    "ridge-council-east-landing": (16.4, 16.4, 16.4, 15.92, 15.28, 15)
}

# Native centre-lines branch and overlap over the full width of stone roads.
# Recess secondary paving slightly so their exposed flagstone tops do not
# occupy the exact same plane. Each pad takes over the visible surface at a fork.
BEDDING_OFFSET = {
    "central-hallfront": -.012, "hallfront-door-hall-roof": -.017,
    "hallfront-food-lane": -.004, "food-lane-door-loggia-roof": -.018,
    "food-lane-e-plaza": -.014, "east-fork-approach": -.006,
    "east-bridge-approach": -.011,
    "bamboo-bamboo-aisle": -.004, "bamboo-aisle-door-bamboo-1": -.010,
    "bamboo-aisle-door-bamboo-2": -.017, "bamboo-aisle-door-bamboo-3": -.023,
    "bamboo-door-bamboo-4": -.011, "bamboo-door-bamboo-5": -.020,
    "council-front-landing-council-east-landing": -.013,
    "upper-court-door-elder-w": -.008, "upper-court-door-master": -.015,
    "upper-east-door-elder-e": -.012
}

def route_knots(path):
    """(source_u,source_v,nominal_z) triples for a built road."""
    profile = Z_PROFILES[path["id"]]
    if isinstance(profile, (int,float)):
        profile = [profile]*len(path["points"])
    assert len(profile) == len(path["points"]), path["id"]
    return [(*pt,z+BEDDING_OFFSET.get(path["id"],0.)) for pt,z in zip(path["points"],profile)]

def steps_between(z0,z1):
    return max(0,ceil(abs(z1-z0)/MAX_RISER - 1e-8))

def segment_height(z0,z1,t,stepped=True):
    n = steps_between(z0,z1)
    if n == 0: return z0 + STONE_TOP
    t = max(0.,min(1.,t))
    if stepped:
        t = min(n,floor(t*(n+1)))/n
    return z0+(z1-z0)*t+STONE_TOP

def nearest_height(path, u, v, stepped=True):
    """Return (XY distance in metres, nominal or stepped paving-top z in metres)."""
    knots = route_knots(path)
    nearest = (float("inf"), 0.)
    for (x0,y0,z0),(x1,y1,z1) in zip(knots,knots[1:]):
        dx,dy=x1-x0,y1-y0
        t=max(0.,min(1.,((u-x0)*dx+(v-y0)*dy)/(dx*dx+dy*dy)))
        nearest = min(nearest,(.05*hypot(u-x0-t*dx,v-y0-t*dy),segment_height(z0,z1,t,stepped)))
    return nearest

def intended_height(world, path_id, u, v, stepped=True):
    return nearest_height(next(p for p in world["paths"] if p["id"]==path_id),u,v,stepped)[1]
