#!/bin/sh
# Rebuild every character sprite in src/art/generated/ from the videos in art/raw/.
# Needs: pip install opencv-python-headless numpy
set -e
cd "$(dirname "$0")/.."
run() { python3 -I scripts/video-to-sprite.py "art/raw/$1.mp4" "$@"; }
run archer_idle    --height 50 --frames 6 &
run mage_idle      --height 53 --frames 6 --key green --glow purple &
run icewizard_idle --height 58 --frames 6 --glow cyan &
run goblin_walk    --height 34 --frames 8 --glow yellow &
wait
# the shot must share the idle sprite's scale and feet, so it runs after it
run archer_attack  --height 50 --frames 4 --picks 18,24,27,63 --like archer_idle --main-only &
run orc_walk       --height 45 --frames 8 &
# the warlord is the orc's video at a larger size, never a stretched sprite
python3 -I scripts/video-to-sprite.py art/raw/orc_walk.mp4 warlord_walk --height 60 --frames 8 &
run cyclops_walk   --height 68 --frames 8 --glow yellow &
run dragon_fly     --height 84 --frames 8 --glow yellow &
wait
