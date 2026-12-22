#!/usr/bin/env bash
# Requiere: descargas/quaternius/*.glb (Poly Pizza) y descargas/kaykit-hex (git clone --depth 1 del Medieval Hexagon Pack).
# Hornea y optimiza todos los modelos que usa Albor.
set -e
cd "$(dirname "$0")"   # trabaja dentro de scripts/arte
RAIZ=../..
Q=$RAIZ/descargas/quaternius
K=$RAIZ/descargas/kaykit-hex/addons/kaykit_medieval_hexagon_pack/Assets/gltf/decoration
OUT=$RAIZ/public/assets/glb
rm -rf crudo; mkdir -p crudo  # crudo/ es temporal; rm -f $OUT/*.glb
h() { node hornear.mjs "$1" crudo/$2.glb $3; }
h $Q/sheep.glb oveja 0.13; h $Q/horse.glb caballo 0.2; h $Q/cow.glb vaca 0.16; h $Q/deer.glb cierva 0.19
h $Q/stag.glb ciervo 0.25; h $Q/wolf.glb lobo 0.13; h $Q/fox.glb zorro 0.1
h $K/props/resource_lumber.gltf troncos 0.12; h $K/props/resource_stone.gltf bloques 0.12
h $K/props/wheelbarrow.gltf carretilla 0.09; h $K/props/barrel.gltf barril 0.08
h $K/props/sack.gltf saco 0.06; h $K/props/crate_A_small.gltf caja 0.06
h $K/nature/rock_single_A.gltf roca-a 0.1; h $K/nature/rock_single_C.gltf roca-c 0.1
for f in crudo/*.glb; do
  n=$(basename $f); extra="--simplify-error 0.004"
  case $n in ciervo.glb|cierva.glb|lobo.glb|zorro.glb|caballo.glb|vaca.glb|oveja.glb) extra="--simplify-ratio 0.4 --simplify-error 0.012";; esac
  npx -y @gltf-transform/cli@4.5.1 optimize $f $OUT/$n --compress meshopt --texture-compress false --palette false --instance false --vertex-layout separate $extra > /dev/null
done
