#!/usr/bin/env bash
# Etapa 4d: piezas de KayKit Forest Nature Pack 1.0 y KayKit Resource Bits 1.0 (CC0, Kay Lousberg).
# Descomprimidos en descargas/ (cada .zip en su carpeta). Datos no confiables: hornear.mjs solo LEE
# el .gltf, su .bin y el .png del atlas (nunca se ejecuta nada de esas carpetas).
#   d-*  decorado: roca y arbusto (el juego solo usa la FORMA y los pinta con el color del terreno) y
#        dos árboles (pino y de copa) con su color, simplificados fuerte en todo.sh.
#   r-*  recursos y piezas de las mejoras (pepitas, lingote, piedra, tela, troncos, tablas, ladrillos).
# Uso: bash naturaleza.sh carpeta-salida   (desde scripts/arte; lo llama todo.sh)
set -e
SAL=${1:?falta la carpeta de salida}
F=../../descargas/KayKit_Forest_Nature_Pack_1.0_FREE/KayKit_Forest_Nature_Pack_1.0_FREE/Assets/gltf
B=../../descargas/KayKit_ResourceBits_1.0_FREE/KayKit_ResourceBits_1.0_FREE/Assets/gltf
h() { node hornear.mjs "$1" "$SAL/$2.glb" "$3" "${4:-0}" > /dev/null; echo "  $2"; }
# Decorado (alto final en radios de casilla; las de código medían parecido).
h $F/Rock_1_A_Color1.gltf d-roca 0.1
h $F/Bush_2_A_Color1.gltf d-arbusto 0.09
# Recursos y mejoras.
h $B/Iron_Nuggets.gltf r-pepitas 0.06
h $B/Iron_Bar.gltf r-lingote 0.03
h $B/Iron_Nugget_Medium.gltf r-pepita 0.035
h $B/Stone_Chunks_Small.gltf r-piedras 0.07
h $B/Stone_Bricks_Stack_Small.gltf r-ladrillos 0.08
h $B/Stone_Brick.gltf r-bloque 0.035
h $B/Textiles_A.gltf r-tela 0.06
h $B/Wood_Log_A.gltf r-tronco 0.05
h $B/Wood_Planks_Stack_Small.gltf r-tablas 0.035
# Árboles (pino y de copa redonda): simplificados fuerte en todo.sh (~65-90 triángulos) porque hay cientos.
h $F/Tree_4_A_Color1.gltf d-pino 0.4
h $F/Tree_2_A_Color1.gltf d-arbol 0.38
