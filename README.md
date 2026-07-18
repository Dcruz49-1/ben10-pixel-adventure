# Ben10 Pixel Adventure

Juego fan-made educativo en HTML5, CSS3 y JavaScript puro con Canvas 2D. Funciona sin internet y usa las imagenes proporcionadas como base de los sprites.

## Como iniciar

Abre `index.html` en tu navegador. Si algun navegador bloquea archivos locales, ejecuta `INICIAR_JUEGO.bat` y se abrira una direccion local.

El menu principal permite jugar, seleccionar nivel, ver controles, cambiar configuracion y revisar creditos. Funciona con mouse, teclado y pantalla tactil.

## Controles de computadora

- A / ←: izquierda
- D / →: derecha
- W / ↑ / Espacio: salto
- S / ↓: bajar o agacharse
- Shift: correr
- O: golpe cercano
- I: ataque a distancia
- K: movimiento especial
- E: interactuar
- Q: cambiar transformacion
- P / Escape: pausa
- S: activar o desactivar efectos de sonido desde el menu
- F2: modo depuracion

## Controles de celular

En horizontal aparecen la cruceta izquierda para movimiento, salto y descenso, y tres botones de ataque: puño para golpe cercano, proyectil para ataque a distancia y energia para movimiento especial. Tambien hay botones compactos para interactuar y cambiar transformacion. En vertical se pausa la partida y aparece el aviso para girar el dispositivo.

Al iniciar desde celular, el juego intenta entrar en pantalla completa y bloquear horizontal si el navegador lo permite. Si el navegador lo rechaza, el canvas ocupa igualmente todo el viewport disponible.

## Transformaciones

- Fuerte: golpe cercano potente, proyectil pesado y onda de choque.
- Veloz: combo rapido, proyectil veloz y embestida especial.
- Fuego: bolas de fuego y explosion especial.
- Agil: salto superior, corte a distancia y ataque giratorio.
- Resistente: mejor defensa, rayo pesado y onda defensiva.

## Objetivo

En cada nivel debes pasar sobre el Omnitrix para abrir automaticamente el selector de transformacion, derrotar secuaces, vencer al jefe y abrir la puerta de salida. Hay exactamente un punto de recuperacion por nivel; entrega salud completa y una vida solo una vez.

Los villanos tienen presentacion, preparacion de ataques, embestidas, proyectiles o areas segun el nivel, segunda fase y derrota animada. La puerta se abre despues de terminar la animacion de derrota del jefe.

## Reglas de daño

El ambiente solo daña al jugador. Villanos y secuaces son inmunes a fuego, trampas, caidas y ataques del escenario. Los enemigos tampoco se dañan entre ellos. Solo Ben transformado puede dañar enemigos con O, I y K.

Los secuaces persiguen al jugador y pueden saltar hacia plataformas alcanzables con cooldown y comprobacion de aterrizaje. Los villanos atacan con mayor frecuencia, eligen patrones segun distancia y fase, y evitan repetir siempre el mismo ataque.

## Dificultad y recarga

La dificultad aumenta por nivel: nivel 1 medio, nivel 2 alto y nivel 3 muy alto. Hay mas secuaces, mas vida, mas daño y jefes mas agresivos en cada nivel. Los jefes tienen 260, 400 y 600 puntos de vida respectivamente; el jefe final tiene tres fases.

El ataque a distancia con I tiene 10 cargas. Cada disparo consume una carga; al llegar a 0 comienza una recarga exacta de 10 segundos. Durante la recarga no se puede disparar, pero O y K siguen funcionando. El HUD y el boton tactil de proyectil muestran cargas y tiempo restante.

La IA de combate usa roles dinamicos para rodear al jugador: atacantes izquierdo/derecho, frontal, distancia y apoyo. Los secuaces tienen preparacion, ataque y recuperacion; el cooldown comienza al terminar la recuperacion, usan tokens para no golpear todos a la vez y se separan suavemente para evitar amontonamientos. Los villanos se mantienen en movimiento, persiguen, hacen strafe, saltan, esquivan proyectiles cercanos y se reposicionan si quedan atascados. Con F2 se muestran hitboxes, estado, rol, cooldown y movimiento acumulado para depuracion.

## Solucion de problemas

Si no carga un sprite, usa el archivo `INICIAR_JUEGO.bat`. Si el audio no suena, haz clic o pulsa una tecla primero: los navegadores solo permiten audio despues de una interaccion.

## Limitaciones de los recursos

Las imagenes entregadas son poses individuales, no hojas de animacion completas. Por eso el juego anima con desplazamiento, parpadeo, particulas, escala moderada y volteo horizontal. Los fondos grises y cuadriculados fueron eliminados con recortes y tolerancia de color en archivos derivados dentro de `assets/processed/`.
