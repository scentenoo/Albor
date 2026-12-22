#!/usr/bin/env bash
# Requiere (git clone --depth 1 / descargas de Poly Pizza, en descargas/, que está en .gitignore):
#   descargas/quaternius/*.glb, descargas/kaykit-hex (Medieval Hexagon Pack),
#   descargas/adventurers (KayKit-Character-Pack-Adventures-1.0).
# Hornea y optimiza todos los modelos que usa Albor y reescribe public/assets/assets.json.
set -e
cd "$(dirname "$0")"   # trabaja dentro de scripts/arte
RAIZ=../..
Q=$RAIZ/descargas/quaternius
K=$RAIZ/descargas/kaykit-hex/addons/kaykit_medieval_hexagon_pack/Assets/gltf/decoration
OUT=$RAIZ/public/assets/glb
rm -rf crudo; mkdir -p crudo  # crudo/ es temporal
h() { node hornear.mjs "$1" crudo/$2.glb $3; }
h $Q/sheep.glb oveja 0.13; h $Q/horse.glb caballo 0.2; h $Q/cow.glb vaca 0.16; h $Q/deer.glb cierva 0.19
h $Q/stag.glb ciervo 0.25; h $Q/wolf.glb lobo 0.13; h $Q/fox.glb zorro 0.1
h $K/props/resource_lumber.gltf troncos 0.12; h $K/props/resource_stone.gltf bloques 0.12
h $K/props/wheelbarrow.gltf carretilla 0.09
h $K/props/sack.gltf saco 0.06; h $K/props/crate_A_small.gltf caja 0.06
bash unidades.sh crudo
bash edificios.sh crudo
for f in crudo/*.glb; do
  n=$(basename $f); extra="--simplify-error 0.004"
  case $n in
    ciervo.glb|cierva.glb|lobo.glb|zorro.glb|caballo.glb|vaca.glb|oveja.glb) extra="--simplify-ratio 0.4 --simplify-error 0.012";;
    u-*) extra="--simplify-ratio 0.1 --simplify-error 0.03";;    # personajes: ~700 triángulos
    e-*) extra="--simplify-ratio 0.15 --simplify-error 0.03";;   # edificios: ~600-1500 triángulos
  esac
  npx -y @gltf-transform/cli@4.5.1 optimize $f $OUT/$n --compress meshopt --texture-compress false --palette false --instance false --vertex-layout separate $extra > /dev/null
done
node lista.mjs
