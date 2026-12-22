#!/usr/bin/env bash
# Unidades: personajes de KayKit Adventurers (CC0) horneados en una pose fija, con sus armas y
# piezas hechas con código (lanzas, arcos, mochilas, sombreros). Lo que va del color del jugador
# queda marcado con la máscara (alfa de COLOR_0): capas, escudos "_color" y telas de facción.
# Uso: bash unidades.sh carpeta-salida   (desde scripts/arte; lo llama todo.sh)
set -e
SAL=${1:?falta la carpeta de salida}
A=../../descargas/adventurers/addons/kaykit_character_pack_adventures/Characters/gltf
X=../../Assets/gltf   # accesorios, relativo a la carpeta del personaje
# Celdas del atlas con la tela de facción de cada personaje (columna,fila en la grilla 8×4).
MK="--mascara=0,1;2,2"          # caballero: rojo
MB="--mascara=0,1;1,1;2,2"      # bárbaro: azul
MR="--mascara=0,1;1,1;1,2"      # pícaro: verde
NADA="--con=_"                  # sin las armas que trae el personaje
# Ancla de la cabeza (para casco, pañuelo y plumas de cada pueblo) y pivote en la cadera.
COMUN="--ancla=cabeza:head --centro=hips"
u() { local n=$1; shift; node hornear.mjs "$@" $COMUN >"$SAL/$n.log" && mv "$SAL/tmp.glb" "$SAL/u-$n.glb" && mv "$SAL/tmp.anclas.json" "$SAL/u-$n.anclas.json" && head -c 120 "$SAL/$n.log" && echo; }
MADERA=6b4a2f; HIERRO=c9ccd0; CUERDA=d8c49a

# --- base ---
u colono $A/Barbarian.glb "$SAL/tmp.glb" 0.5 0 --pose=Idle $NADA $MB --sin=Barbarian_Hat \
  --caja=chest:0,0.02,-0.13:0.2,0.2,0.12:8a5a34 --caja=chest:0,0.14,-0.13:0.22,0.06,0.07:$CUERDA \
  --palo=handslot.r:0.42:0.011:$MADERA:0.12:7a7d80:-x
u explorador $A/Rogue.glb "$SAL/tmp.glb" 0.5 0 --pose=Idle $NADA $MR --en=handslot.r:$X/staff.gltf:1.5 \
  --palo=head:0.018:0.15:5a3f2a:0.2 --palo=head:0.07:0.08:5a3f2a:0.24
u guerrero $A/Barbarian.glb "$SAL/tmp.glb" 0.5 0 --pose=Idle --con=1H_Axe --agrandar=1H_Axe:1.5 $MB --sin=Barbarian_Hat \
  --en=handslot.l:$X/shield_round_color.gltf:1.35
u arquero $A/Rogue_Hooded.glb "$SAL/tmp.glb" 0.5 0 --pose=Idle $NADA $MR --arco=handslot.l:0.27:9a6a3a:x:y \
  --caja=chest:0.04,0.0,-0.12:0.07,0.24,0.07:7a4a2a
u jinete-torso $A/Knight.glb "$SAL/tmp.glb" 0.36 0 --pose=Idle $NADA $MK --sin=Knight_Helmet,Knight_LegLeft,Knight_LegRight \
  --palo=handslot.r:0.7:0.011:$MADERA:0.22:$HIERRO:-x
u lancero $A/Knight.glb "$SAL/tmp.glb" 0.5 0 --pose=Idle $NADA $MK --sin=Knight_Helmet \
  --en=handslot.l:$X/shield_square_color.gltf:1.25 --palo=handslot.r:0.8:0.011:$MADERA:0.27:$HIERRO:-x
u guardia-de-hierro $A/Knight.glb "$SAL/tmp.glb" 0.5 0 --pose=Blocking --con=1H_Sword --agrandar=1H_Sword:1.3 $MK \
  --en=handslot.l:$X/shield_badge_color.gltf:1.5
u ballestero $A/Rogue.glb "$SAL/tmp.glb" 0.5 0 --pose=2H_Ranged_Aiming --con=2H_Crossbow --agrandar=2H_Crossbow:1.3 $MR
u tirador-de-mecha $A/Rogue.glb "$SAL/tmp.glb" 0.5 0 --pose=2H_Ranged_Aiming $NADA $MR \
  --palo=handslot.r:0.48:0.014:4a3426:0.1:3a3a3a:y --palo=head:0.02:0.17:2b2b30:0.2 --palo=head:0.08:0.085:2b2b30:0.25

# --- únicas de cada pueblo ---
u hondero-de-altura $A/Barbarian.glb "$SAL/tmp.glb" 0.5 0 --pose=Throw@0.25 $NADA $MB --sin=Barbarian_Hat \
  --palo=handslot.r:0.26:0.006:$CUERDA:0.1::-x --caja=chest:0.1,-0.1,0.06:0.07,0.06,0.05:$CUERDA
u centinela-del-paso $A/Knight.glb "$SAL/tmp.glb" 0.5 0 --pose=Idle $NADA $MK \
  --en=handslot.l:$X/shield_spikes_color.gltf:1.35 --palo=handslot.r:0.9:0.013:$MADERA:0.32:$HIERRO:-x
u rompemuros $A/Barbarian.glb "$SAL/tmp.glb" 0.5 0 --pose=2H_Melee_Idle --con=2H_Axe --agrandar=2H_Axe:1.45 $MB
u rastreador-de-fronda $A/Rogue_Hooded.glb "$SAL/tmp.glb" 0.5 0 --pose=Idle --con=Knife,Knife_Offhand --agrandar=Knife:1.4 --agrandar=Knife_Offhand:1.4 $MR
u cerbatanero $A/Rogue.glb "$SAL/tmp.glb" 0.5 0 --pose=1H_Ranged_Aiming $NADA $MR --palo=handslot.r:0.5:0.012:9a7a3a:0.1::x
u guardian-del-bosque $A/Barbarian.glb "$SAL/tmp.glb" 0.5 0 --pose=Idle $NADA $MB --sin=Barbarian_Hat \
  --palo=handslot.r:0.36:0.035:5a3a22:0.12::-x --en=handslot.l:$X/shield_round_color.gltf:1.35
