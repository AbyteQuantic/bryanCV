# Ruleta de karaoke: reglas del juego

Reunión de amigos, 2 a 30 personas, cada una con su celular, en `/roulette`.
El estado de la sala vive en Redis y los celulares lo consultan cada 1 a 4 segundos:
cada segundo cuando alguien está por girar.
El motor está en `src/lib/roulette/game.js`; sus pruebas y las de permisos, en `tests/roulette/`.

## Sala e inscripción

1. El administrador define el cupo (2 a 30) y lo puede cambiar después, nunca por debajo de los inscritos.
2. Comparte un link por WhatsApp o muestra el código QR, que lleva al mismo link. Cada persona escoge
   3 géneros, 3 bandas y de 3 a 15 canciones. Los géneros sugieren bandas y las bandas sugieren canciones; en el sorteo solo entran las canciones.
   Si quiere, llena cada paso al azar. En canciones decide cuántas van al azar y cuántas escoge, entre 3 y 15 en total.
   Volver a mezclar cambia solo las del azar; si llegan menos, se conservan algunas de las anteriores. Las que quita y vuelve a escoger son suyas, y no salen las que ya no puede cantar.
3. La inscripción cuenta cuando está completa. Solo entonces ocupa cupo, entra a los turnos y vota.
4. El administrador también puede inscribirse; ocupa un cupo.
5. Para entrar o mirar hace falta la palabra de la reunión. El administrador la define al crear la sala y
   la cambia cuando quiera: los inscritos siguen adentro, y los demás necesitan la nueva. No importan
   mayúsculas ni tildes, y el mensaje de WhatsApp no la incluye.
   Hay un link de administrador, distinto al de participantes, para recuperar el control desde otro
   celular. Cada participante tiene también un link propio para recuperar su lugar.
6. Se inicia con 2 inscritos o más, aunque el cupo no esté lleno.

## Rondas y turnos

7. En cada ronda cantan todos, una canción cada quien. El administrador sortea quién canta entre los que
   faltan. Después, esa persona gira la ruleta de canciones desde su celular; el administrador puede girar
   por ella si no puede hacerlo. Todos ven las dos ruletas parar al mismo tiempo.
8. Con 3 o más participantes, quien cerró una ronda no abre la siguiente.
9. Saltar a alguien lo manda al final de la ronda. Si se le salta otra vez, no canta en esa ronda.
10. Quien llega tarde queda al final de la ronda actual, también si se inscribe mientras canta la última persona.
    Si la ronda ya terminó, entra en la siguiente. La inscripción le dice en cuál ronda canta y desde cuándo vota.
11. No hay número fijo de rondas: el administrador abre otra o termina. Si termina a mitad de ronda,
    cuentan los turnos ya cerrados, y puede retomar.

## Canción

12. El switch se puede mover en cualquier momento y vale desde el próximo giro de canciones. Si ya hay alguien
    con el turno y no ha girado, su ruleta cambia de una vez. La canción que ya salió no cambia.
    - Por persona: sale una de las canciones de quien canta.
    - Global: sale una de las que escogieron entre todos. Una canción repetida entre varios cuenta una vez.
      Quien escogió más canciones aporta más a la bolsa.
13. Nadie repite una canción en la misma partida. Otra persona sí puede cantarla, una sola vez: cada canción
    suena máximo dos veces, con dos personas distintas. Primero salen las que nadie ha cantado.
    La misma canción en otro álbum cuenta como la misma si coinciden título y artista.
    La ruleta muestra solo las que pueden salir, hasta 15 a la vez.
    - Si en modo por persona a alguien se le acaban las suyas, le sale una de los demás.
    - Si tampoco queda ninguna de los demás, esa persona no sale sorteada y la ronda se puede cerrar sin ella.
      Cuando nadie tiene canciones, hay que agregar más o terminar la partida.
    - Si alguien sale de la sala, lo que cantó deja de contar para estos límites.
    - Cada quien puede agregar y quitar canciones durante la partida, siempre entre 3 y 15. Quitar una canción
      ya cantada y volver a ponerla no permite repetirla. "Otra partida" las habilita todas otra vez.
14. Cada participante tiene un comodín por partida para cambiar su canción. El administrador puede
    cambiarla cuando haga falta. En ambos casos se borran los votos de ese turno, y la canción
    descartada no vuelve a salir en él. Si no queda otra, no se cambia y el comodín no se gasta. Solo se puede antes de marcar que terminó de cantar.

## Votación y puntaje

15. La votación se abre cuando quien canta gira y sale la canción. Votan los inscritos en ese momento, menos quien canta.
16. Un voto de 1 a 5 estrellas por persona y turno. Se puede cambiar hasta el cierre.
17. La votación no cierra mientras se canta. Cuando quien canta o el administrador marca que terminó,
    cierra al votar todos, a los 45 segundos o cuando el administrador la cierra.
18. El promedio se muestra al cerrar; antes solo se ve quiénes ya votaron,
    no cuántas estrellas dieron.
19. Un turno cerrado no se modifica.
20. Puntaje = estrellas recibidas / votos recibidos. Un turno sin votos no suma ni resta.
21. Para tener puesto hay que haber cantado al menos la mitad de las rondas jugadas, redondeando hacia
    arriba. Los demás salen en la tabla sin puesto. Desempate: más turnos cantados; si sigue, comparten puesto.

## Administración

22. Sacar a alguien libera su cupo, lo retira de la tabla y de los turnos, y quita sus canciones de la
    bolsa. Los votos que ya dio se conservan. Si estaba cantando, el turno se anula.
23. "Otra partida" borra turnos y puntajes y conserva inscritos y canciones. "Vaciar sala" borra también
    a los inscritos. El link no cambia en ningún caso.
24. El administrador puede eliminar la sala: el link deja de servir para todos. En el inicio ve las salas que
    creó desde ese celular, para volver a ellas o eliminarlas. Sin actividad, se borran solas a los 7 días.

## Personas, récords y coadministradores

25. Para inscribirse hace falta el número de celular. Quien ya jugó recibe su nombre, su figura y sus
    selecciones si entra desde el mismo navegador; desde otro las escoge de nuevo, pero suma al mismo récord. Si ya está en la sala, recupera su lugar, y el celular anterior lo
    pierde. Si era coadministrador, hay que nombrarlo otra vez.
26. Hay tres récords: de la sala (la tabla), de turnos (los mejores de la sala y de siempre) y general, que suma
    todas las salas en que ha jugado alguien de esta sala o gente que haya jugado con ellos. El general ordena por victorias, luego promedio y luego votos recibidos.
27. Gana la partida quien queda en el primer puesto cuando se muestra el podio; un empate cuenta para ambos. Si
    se sigue jugando, vale el siguiente podio. Una partida sin podio suma turnos y votos, no victorias.
    Salir después del podio no cambia el resultado.
28. Los récords quedan aunque se elimine la sala. Salir de una sala quita lo cantado en esa partida. Cada
    persona puede borrar su celular y su récord desde el navegador donde se registró. Quien no registró celular no entra al récord general.
29. Quien creó la sala puede nombrar coadministradores entre los inscritos. Hacen todo menos nombrar a otros,
    vaciar la sala y eliminarla.

## Notas técnicas

- Cada cambio se guarda solo si la sala sigue en la versión leída; si otro celular escribió antes, se
  vuelve a leer y se repite. Por eso las funciones de `game.js` son puras.
- La versión que compara cada celular incluye su identidad: así una consulta que salió antes de
  inscribirse no deja la pantalla sin el inscrito.
- Quien acierta la palabra recibe un pase que deja de servir al cambiarla. Se permiten 40 fallos cada
  10 minutos por conexión y sala; acertar no gasta intentos, porque en la reunión todos comparten el mismo wifi.
- El cierre a los 45 segundos se calcula al leer, sin tarea programada.
- El link de administrador y el de "pasar mi lugar" llevan la clave después de `#`, que el navegador no
  envía al servidor.
- Apple permite unas 20 búsquedas por minuto por IP. El servidor guarda las respuestas un día y, si
  falla, el celular le pregunta directo a Apple.
- El número de celular no se guarda: se guarda una huella hecha con una clave de la base y otra del
  servidor (`ROULETTE_PHONE_SECRET`; si cambia, se pierde el vínculo con los récords). No hay
  verificación por SMS, así que quien sepa el número de otra persona podría entrar como ella.
- La página pide al navegador que no la traduzca. El traductor de Chrome reemplaza los textos que React
  controla y la pantalla se caía al editar canciones.
- `ROULETTE_KEY_PREFIX` separa los datos de prueba de los reales.
- Las carátulas vienen de Apple y las fotos de artistas de la búsqueda pública de Deezer, que tampoco pide clave.
  A Deezer solo se le envía el nombre del artista. La foto se usa si el nombre coincide; si no, sale la inicial.
