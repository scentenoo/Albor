#!/usr/bin/env bash
# Edificios de KayKit Medieval Hexagon (CC0): variante roja, con la celda roja del atlas (columna 1,
# fila 3) marcada como máscara para que lleve el color del jugador. Lo que no existe en el kit
# (monumento, granero, biblioteca, puerto, cumbres, únicos de Avelí y Kauri) se arma con código.
# Uso: bash edificios.sh carpeta-salida   (desde scripts/arte; lo llama todo.sh)
set -e
SAL=${1:?falta la carpeta de salida}
R=../../descargas/kaykit-hex/addons/kaykit_medieval_hexagon_pack/Assets/gltf/buildings/red
M="--mascara=1,3"
e() { local n=$1; shift; node hornear.mjs "$@" >"$SAL/$n.log" && mv "$SAL/tmp.glb" "$SAL/e-$n.glb" && head -c 110 "$SAL/$n.log" && echo; }
e cuartel $R/building_barracks_red.gltf "$SAL/tmp.glb" 0.3 0 $M
e mercado $R/building_market_red.gltf "$SAL/tmp.glb" 0.19 0 $M
e templo $R/building_church_red.gltf "$SAL/tmp.glb" 0.36 0 $M
e torre-base $R/building_tower_base_red.gltf "$SAL/tmp.glb" 0.3 0 $M
e torreon $R/building_tower_B_red.gltf "$SAL/tmp.glb" 0.42 0 $M
e mina $R/building_mine_red.gltf "$SAL/tmp.glb" 0.2 0 $M
e herreria $R/building_blacksmith_red.gltf "$SAL/tmp.glb" 0.26 0 $M
e pozo $R/building_well_red.gltf "$SAL/tmp.glb" 0.15 0 $M
