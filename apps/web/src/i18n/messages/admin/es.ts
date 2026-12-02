import type { AdminMessages } from './en.ts';

export const adminEs: AdminMessages = {
  'admin.title': 'Panel de administración',
  'admin.backToGame': 'Volver al juego',

  // Shell
  'admin.tabs.label': 'Secciones de administración',
  'admin.tabs.tracks': 'Temas',
  'admin.tabs.matchups': 'Enfrentamientos',
  'admin.tabs.settings': 'Ajustes',
  'admin.logout': 'Cerrar sesión',
  'admin.loggedOut': 'Cerraste la sesión.',
  'admin.loadError': 'No se pudieron cargar los datos de administración.',
  'admin.offline': 'No se pudo conectar con el servidor.',

  // Errors
  'admin.error.invalid': 'El servidor rechazó estos valores.',
  'admin.error.notFound': 'Ya no existe. Recarga la página.',
  'admin.error.conflict': 'El cambio entra en conflicto con los datos actuales. Recarga la página.',
  'admin.error.tooLarge': 'El archivo es demasiado grande para el servidor.',
  'admin.error.fileType': 'El servidor no acepta este tipo de archivo.',
  'admin.error.rateLimited': 'Demasiados intentos. Espera un minuto y vuelve a intentarlo.',

  // Login
  'admin.login.title': 'Acceso de administración',
  'admin.login.subtitle':
    'Ingresa la clave maestra para gestionar los temas, los enfrentamientos y los ajustes del juego.',
  'admin.login.keyLabel': 'Clave maestra',
  'admin.login.show': 'Mostrar',
  'admin.login.hide': 'Ocultar',
  'admin.login.showKey': 'Mostrar la clave maestra',
  'admin.login.hideKey': 'Ocultar la clave maestra',
  'admin.login.submit': 'Desbloquear',
  'admin.login.submitting': 'Comprobando…',
  'admin.login.required': 'Ingresa la clave maestra.',
  'admin.login.wrongKey': 'La clave maestra no es correcta.',
  'admin.login.expired': 'Tu sesión expiró. Vuelve a ingresar la clave maestra.',

  // Validation
  'admin.validation.titleRequired': 'El título no puede estar vacío.',
  'admin.validation.titleTooLong': 'Usa como máximo {max} caracteres.',
  'admin.validation.bpmRange': 'Ingresa un BPM entre {min} y {max}.',
  'admin.validation.offsetRange': 'Ingresa un número entero de milisegundos entre 0 y {max}.',
  'admin.validation.fileRequired': 'Elige un archivo de audio.',
  'admin.validation.fileType': 'Tipo de archivo no admitido. Formatos permitidos: {types}.',
  'admin.validation.fileEmpty': 'El archivo está vacío.',
  'admin.validation.fileSize': 'El archivo es demasiado grande (máximo {max} MB).',
  'admin.validation.pitchRange': 'Ingresa un valor entre {min} y {max}.',
  'admin.validation.physics': 'Ingresa un valor mayor que 0 y menor que 1.',
  'admin.validation.keymap': 'Hay teclas asignadas a más de una acción.',

  // Tracks
  'admin.tracks.heading': 'Biblioteca de temas',
  'admin.tracks.description':
    'Todos los loops que el juego puede cargar. Los cambios se guardan al salir de un campo o al pulsar Enter.',
  'admin.tracks.search': 'Buscar por título',
  'admin.tracks.searchPlaceholder': 'Buscar loops…',
  'admin.tracks.filterCategory': 'Categoría',
  'admin.tracks.filterStatus': 'Estado',
  'admin.tracks.allCategories': 'Todas las categorías',
  'admin.tracks.status.all': 'Cualquier estado',
  'admin.tracks.status.enabled': 'Activados',
  'admin.tracks.status.disabled': 'Desactivados',
  'admin.tracks.status.missing': 'Sin archivo de audio',
  'admin.tracks.count': '{shown} de {count} loops',
  'admin.tracks.total': '{count} en la biblioteca',
  'admin.tracks.clearFilters': 'Quitar filtros',
  'admin.tracks.showMore': 'Mostrar {count} más',
  'admin.tracks.empty': 'Ningún loop coincide con estos filtros.',
  'admin.tracks.emptyLibrary':
    'La biblioteca está vacía. Sube un loop o sincroniza los archivos de audio.',
  'admin.tracks.col.preview': 'Escuchar',
  'admin.tracks.col.title': 'Título',
  'admin.tracks.col.bpm': 'BPM',
  'admin.tracks.col.category': 'Categoría',
  'admin.tracks.col.offset': 'Desfase del beat (ms)',
  'admin.tracks.col.enabled': 'Activado',
  'admin.tracks.col.file': 'Archivo de audio',
  'admin.tracks.col.actions': 'Acciones',
  'admin.tracks.fieldFor': '{field} — {title}',
  'admin.tracks.available': 'Disponible',
  'admin.tracks.availableHint': 'El archivo de audio está en el servidor.',
  'admin.tracks.missing': 'Falta',
  'admin.tracks.missingHint':
    'El archivo de audio no está en el servidor: el juego omite este loop. Sincroniza los archivos de audio o vuelve a subirlo.',
  'admin.tracks.origin.catalog': 'Catálogo',
  'admin.tracks.origin.upload': 'Subido',
  'admin.tracks.play': 'Escuchar «{title}»',
  'admin.tracks.stop': 'Detener «{title}»',
  'admin.tracks.previewFailed': 'No se pudo reproducir «{title}».',
  'admin.tracks.saving': 'Guardando…',
  'admin.tracks.saved': '«{title}» guardado.',
  'admin.tracks.saveFailed': 'No se pudo guardar «{title}»; se deshizo el cambio.',
  'admin.tracks.delete': 'Eliminar «{title}»',
  'admin.tracks.deleteTitle': '¿Eliminar este loop?',
  'admin.tracks.deleteBody':
    '«{title}» se quitará de la biblioteca. Esta acción no se puede deshacer.',
  'admin.tracks.deleteMatchupsOne': 'Se usa en 1 enfrentamiento, que también se eliminará.',
  'admin.tracks.deleteMatchupsMany':
    'Se usa en {count} enfrentamientos, que también se eliminarán.',
  'admin.tracks.deleteConfirm': 'Eliminar loop',
  'admin.tracks.deleted': 'Se eliminó «{title}».',
  'admin.tracks.deleteFailed': 'No se pudo eliminar el loop.',

  // Upload
  'admin.upload.open': 'Subir un loop',
  'admin.upload.title': 'Subir un loop',
  'admin.upload.description': 'Formatos permitidos: {types}. Tamaño máximo: {max} MB.',
  'admin.upload.file': 'Archivo de audio',
  'admin.upload.choose': 'Elegir archivo',
  'admin.upload.noFile': 'Ningún archivo seleccionado',
  'admin.upload.fileInfo': '{name} · {size} MB',
  'admin.upload.offsetHint': 'Tiempo desde el inicio del archivo hasta el primer tiempo fuerte.',
  'admin.upload.enabled': 'Disponible en el juego',
  'admin.upload.submit': 'Subir',
  'admin.upload.submitting': 'Subiendo…',
  'admin.upload.failed': 'No se pudo subir el archivo.',

  // Media
  'admin.media.label': 'Archivos de audio',
  'admin.media.summary': '{available} de {total} archivos de audio disponibles',
  'admin.media.missing': 'Faltan {count}',
  'admin.media.allPresent': 'Todos presentes',
  'admin.media.unknown': 'Estado no disponible',
  'admin.media.sync': 'Sincronizar ahora',
  'admin.media.syncing': 'Sincronizando…',
  'admin.media.syncHint':
    'Descarga los archivos del catálogo que faltan y comprueba los que ya están en el servidor.',
  'admin.media.syncStarted': 'Sincronización de audio iniciada.',
  'admin.media.syncDone': 'Sincronización de audio terminada.',
  'admin.media.syncFailed': 'No se pudo iniciar la sincronización.',
  'admin.media.lastError': 'Último error de sincronización: {message}',

  // Track picker
  'admin.picker.placeholder': 'Busca por título o BPM…',
  'admin.picker.empty': 'No se encontraron loops.',
  'admin.picker.more': '{count} más: sigue escribiendo para acotar la lista.',

  // Compatibility
  'admin.compat.playable': 'Jugable: ambos platos pueden alcanzar el mismo tempo.',
  'admin.compat.playableAt': 'Mezclable · {bpm} BPM',
  'admin.compat.playableHint': 'Ambos platos pueden alcanzar este tempo con los faders de pitch.',
  'admin.compat.notMixable': 'No mezclable',
  'admin.compat.notMixableLong':
    'Los jugadores no podrán sincronizar esta pareja. Aun así, puedes guardarla.',
  'admin.compat.target': 'BPM objetivo',
  'admin.compat.deckPitch': 'Pitch plato {n}',
  'admin.compat.bpmDiff': 'Diferencia de BPM: {value} % · rango de pitch: ±{range} %',
  'admin.compat.reason.same': 'El mismo loop está en ambos platos. Elige dos loops distintos.',
  'admin.compat.reason.category': 'Al menos uno de los dos loops debe ser de batería.',
  'admin.compat.reason.pitch':
    'Los tempos están demasiado lejos para un rango de pitch de ±{range} %.',
  'admin.compat.inactive':
    'Usa un loop desactivado o sin archivo de audio: el juego omite este enfrentamiento.',
  'admin.compat.inactiveShort': 'Loop no disponible',

  // Matchups
  'admin.matchups.heading': 'Enfrentamientos',
  'admin.matchups.description':
    'Parejas de loops elegidas a mano: cuál suena en el plato 1 (izquierda) y cuál en el plato 2 (derecha).',
  'admin.matchups.modeTitle': 'Cómo los usa el juego',
  'admin.matchups.modeCurrent': 'Modo actual',
  'admin.matchups.mode.random':
    'Aleatorio: en cada ronda elige un enfrentamiento activado al azar. Si no hay ninguno, combina loops compatibles de la biblioteca.',
  'admin.matchups.mode.sequence':
    'Secuencia: los enfrentamientos activados se juegan en el orden de esta lista y luego vuelve a empezar.',
  'admin.matchups.mode.library':
    'Biblioteca: ignora los enfrentamientos y siempre combina loops compatibles de toda la biblioteca.',
  'admin.matchups.libraryWarning': 'El modo actual ignora los enfrentamientos.',
  'admin.matchups.openSettings': 'Cambiar el modo en Ajustes',
  'admin.matchups.create': 'Nuevo enfrentamiento',
  'admin.matchups.deck1Track': 'Loop del plato 1',
  'admin.matchups.deck2Track': 'Loop del plato 2',
  'admin.matchups.swapDecks': 'Intercambiar platos',
  'admin.matchups.pickBoth': 'Elige un loop para cada plato para comprobar si se pueden mezclar.',
  'admin.matchups.duplicate': 'Este enfrentamiento ya existe.',
  'admin.matchups.enabled': 'Activado',
  'admin.matchups.add': 'Agregar enfrentamiento',
  'admin.matchups.added': 'Enfrentamiento agregado.',
  'admin.matchups.addFailed': 'No se pudo agregar el enfrentamiento.',
  'admin.matchups.list': 'Orden de juego',
  'admin.matchups.listHint': 'Arrastra el asa o usa las flechas para cambiar el orden.',
  'admin.matchups.count': '{enabled} de {count} activados',
  'admin.matchups.empty': 'Todavía no hay enfrentamientos. Crea el primero arriba.',
  'admin.matchups.unknownTrack': 'Loop desconocido',
  'admin.matchups.drag': 'Reordenar el enfrentamiento {n}',
  'admin.matchups.moveUp': 'Subir el enfrentamiento {n}',
  'admin.matchups.moveDown': 'Bajar el enfrentamiento {n}',
  'admin.matchups.swap': 'Intercambiar los platos del enfrentamiento {n}',
  'admin.matchups.toggle': 'Enfrentamiento {n} activado',
  'admin.matchups.delete': 'Eliminar el enfrentamiento {n}',
  'admin.matchups.deleteTitle': '¿Eliminar este enfrentamiento?',
  'admin.matchups.deleteBody':
    'Se eliminará «{left}» contra «{right}». Los loops seguirán en la biblioteca.',
  'admin.matchups.deleteConfirm': 'Eliminar enfrentamiento',
  'admin.matchups.deleted': 'Enfrentamiento eliminado.',
  'admin.matchups.deleteFailed': 'No se pudo eliminar el enfrentamiento.',
  'admin.matchups.updateFailed': 'No se pudo actualizar el enfrentamiento; se deshizo el cambio.',
  'admin.matchups.reorderFailed': 'No se pudo guardar el nuevo orden; se deshizo el cambio.',
  'admin.matchups.reordered': 'Enfrentamiento movido a la posición {position}.',

  // Drag and drop (screen readers)
  'admin.dnd.instructions':
    'Para tomar un enfrentamiento, pulsa Espacio o Enter. Muévelo con las flechas y pulsa Espacio o Enter para soltarlo, o Escape para cancelar.',
  'admin.dnd.picked': 'Tomaste el enfrentamiento {n}.',
  'admin.dnd.over': 'El enfrentamiento {n} está sobre la posición {position}.',
  'admin.dnd.dropped': 'Soltaste el enfrentamiento {n} en la posición {position}.',
  'admin.dnd.cancelled': 'Reordenamiento cancelado.',

  // Settings
  'admin.settings.heading': 'Ajustes del juego',
  'admin.settings.description':
    'Se aplican a todos los jugadores la próxima vez que carguen el juego.',
  'admin.settings.mode': 'Selección de temas',
  'admin.settings.modeHint': 'Cómo elige el juego los dos loops de cada ronda.',
  'admin.settings.default': 'Predeterminado',
  'admin.settings.mode.random.title': 'Enfrentamiento aleatorio',
  'admin.settings.mode.random.desc':
    'Elige un enfrentamiento activado al azar en cada ronda. Si no hay enfrentamientos, combina loops compatibles de la biblioteca al azar.',
  'admin.settings.mode.sequence.title': 'Enfrentamientos en orden',
  'admin.settings.mode.sequence.desc':
    'Juega los enfrentamientos activados en el orden de la pestaña Enfrentamientos y luego vuelve a empezar.',
  'admin.settings.mode.library.title': 'Toda la biblioteca',
  'admin.settings.mode.library.desc':
    'Ignora los enfrentamientos y combina al azar loops compatibles de toda la biblioteca.',
  'admin.settings.pitchRange': 'Rango de pitch (%)',
  'admin.settings.pitchRangeHint':
    'Hasta dónde llegan los faders de pitch, de {min} a {max} %. También determina qué loops se pueden mezclar entre sí.',
  'admin.settings.advanced': 'Avanzado: física de los platos',
  'admin.settings.advancedHint': 'Valores entre 0 y 1. Un cambio pequeño tiene un efecto grande.',
  'admin.settings.recordFriction': 'Agarre del disco',
  'admin.settings.recordFrictionHint':
    'Qué tan rápido el disco recupera la velocidad del plato al soltarlo. Cuanto más alto, más rápido.',
  'admin.settings.platterInertia': 'Inercia del motor',
  'admin.settings.platterInertiaHint':
    'Qué tan lento arranca y se detiene el plato con Start / Stop. Cuanto más alto, más lento.',
  'admin.settings.platterFriction': 'Fricción del plato',
  'admin.settings.platterFrictionHint':
    'Qué tan rápido se frena el plato al apagarlo. Cuanto más alto, más rápido.',
  'admin.settings.keymap': 'Distribución de teclado predeterminada',
  'admin.settings.keymapHint':
    'Las teclas con las que empieza cada jugador. Cada uno puede cambiarlas en el juego; sus cambios se guardan en su navegador.',
  'admin.settings.restoreDefaults': 'Restablecer valores predeterminados',
  'admin.settings.unsaved': 'Cambios sin guardar',
  'admin.settings.upToDate': 'Todos los cambios guardados',
  'admin.settings.discard': 'Descartar',
  'admin.settings.save': 'Guardar ajustes',
  'admin.settings.saving': 'Guardando…',
  'admin.settings.saved': 'Ajustes guardados.',
  'admin.settings.saveFailed': 'No se pudieron guardar los ajustes.',
  'admin.settings.invalid': 'Corrige los campos marcados antes de guardar.',
  // Beat grid
  'admin.grid.label': 'Rejilla de beats',
  'admin.grid.status.unchecked': 'Sin analizar',
  'admin.grid.status.verified': 'Rejilla verificada',
  'admin.grid.status.corrected': 'Rejilla corregida',
  'admin.grid.status.doubtful': 'Por revisar',
  'admin.grid.hint.unchecked': 'El audio todavía no se ha analizado.',
  'admin.grid.hint.verified': 'El audio confirma el BPM y el primer tiempo fuerte.',
  'admin.grid.hint.corrected':
    'El BPM o el primer tiempo fuerte se corrigieron a partir del audio.',
  'admin.grid.hint.doubtful':
    'El análisis no pudo confirmar la rejilla. El modo Niveles deja fuera este loop hasta que lo revises.',
  'admin.grid.report': 'Último análisis: {bpm} BPM medidos, {confidence} % de confianza.',
  'admin.grid.analysing': 'Analizando…',
  'admin.grid.filter.all': 'Cualquier rejilla',
  'admin.grid.filter.unchecked': 'Sin analizar',
  'admin.grid.filter.verified': 'Verificada',
  'admin.grid.filter.corrected': 'Corregida',
  'admin.grid.filter.doubtful': 'Por revisar (dudosa)',
  'admin.grid.needReview': '{count} por revisar',
  'admin.grid.notAnalysed': '{count} sin analizar',
  'admin.grid.ok': '{count} verificados o corregidos',
  'admin.grid.showReview': 'Mostrar los loops por revisar',
  'admin.grid.analyse': 'Analizar la rejilla de «{title}»',
  'admin.grid.analyseAll': 'Analizar todos ({count})',
  'admin.grid.analyseAllHint':
    'Analiza uno tras otro los loops disponibles que muestran los filtros actuales.',
  'admin.grid.progress': 'Analizando {done} de {total}',
  'admin.grid.progressCurrent': 'Ahora: «{title}»',
  'admin.grid.progressLabel': 'Análisis de la rejilla',
  'admin.grid.cancel': 'Cancelar el análisis',
  'admin.grid.cancelling': 'Se detendrá al terminar el loop actual…',
  'admin.grid.finished':
    'Análisis terminado: {verified} verificados, {corrected} corregidos, {doubtful} por revisar, {failed} con error.',
  'admin.grid.cancelled':
    'Análisis cancelado tras {done} de {total}: {verified} verificados, {corrected} corregidos, {doubtful} por revisar, {failed} con error.',
  'admin.grid.outcome.verified': 'Rejilla verificada a {bpm} BPM.',
  'admin.grid.outcome.corrected':
    'Rejilla corregida: {bpm} BPM, primer tiempo fuerte a los {offset} ms.',
  'admin.grid.outcome.doubtful': 'No se pudo confirmar la rejilla: necesita una revisión manual.',
  'admin.grid.trackOutcome': '«{title}»: {outcome}',
  'admin.grid.failed': 'No se pudo analizar «{title}».',
  'admin.grid.markVerified': 'Marcar como verificada',
  'admin.grid.markVerifiedFor': 'Marcar como verificada la rejilla de «{title}»',
  'admin.grid.markDoubtful': 'Marcar como dudosa',
  'admin.grid.markDoubtfulFor': 'Marcar como dudosa la rejilla de «{title}»',
  'admin.grid.markedVerified': '«{title}»: rejilla marcada como verificada.',
  'admin.grid.markedDoubtful': '«{title}»: rejilla marcada como pendiente de revisión.',
  'admin.grid.editedHint':
    'Editado a mano: compruébalo con la escucha previa y luego márcalo como verificado.',
  'admin.grid.helpTitle': '¿Qué es la rejilla de beats?',
  'admin.grid.help':
    'Un loop debe durar exactamente un número entero de beats y empezar en su primer tiempo fuerte para que dos platos se mantengan perfectamente a tiempo. El análisis escucha el audio para comprobar el BPM y el primer tiempo fuerte, y los corrige cuando está seguro. Los loops que no puede confirmar quedan «por revisar» y fuera del modo Niveles hasta que los compruebes de oído y los marques como verificados.',
  'admin.upload.analysing': '«{title}» se agregó a la biblioteca. Analizando su rejilla…',
  'admin.upload.analysed': '«{title}» se agregó a la biblioteca. {outcome}',
  'admin.upload.analysisFailed':
    '«{title}» se agregó a la biblioteca, pero no se pudo analizar su rejilla.',
};
