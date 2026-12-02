import type { AdminMessages } from './en.ts';

export const adminFr: AdminMessages = {
  'admin.title': 'Panneau d’administration',
  'admin.backToGame': 'Retour au jeu',

  // Shell
  'admin.tabs.label': 'Sections d’administration',
  'admin.tabs.tracks': 'Morceaux',
  'admin.tabs.matchups': 'Duels',
  'admin.tabs.settings': 'Réglages',
  'admin.logout': 'Se déconnecter',
  'admin.loggedOut': 'Vous êtes déconnecté.',
  'admin.loadError': 'Impossible de charger les données d’administration.',
  'admin.offline': 'Impossible de joindre le serveur.',

  // Errors
  'admin.error.invalid': 'Le serveur a refusé ces valeurs.',
  'admin.error.notFound': 'Cet élément n’existe plus. Rechargez la page.',
  'admin.error.conflict':
    'La modification entre en conflit avec les données actuelles. Rechargez la page.',
  'admin.error.tooLarge': 'Le fichier est trop volumineux pour le serveur.',
  'admin.error.fileType': 'Le serveur n’accepte pas ce type de fichier.',
  'admin.error.rateLimited': 'Trop de tentatives. Patientez une minute avant de réessayer.',

  // Login
  'admin.login.title': 'Accès administrateur',
  'admin.login.subtitle':
    'Saisissez la clé maîtresse pour gérer les morceaux, les duels et les réglages du jeu.',
  'admin.login.keyLabel': 'Clé maîtresse',
  'admin.login.show': 'Afficher',
  'admin.login.hide': 'Masquer',
  'admin.login.showKey': 'Afficher la clé maîtresse',
  'admin.login.hideKey': 'Masquer la clé maîtresse',
  'admin.login.submit': 'Déverrouiller',
  'admin.login.submitting': 'Vérification…',
  'admin.login.required': 'Saisissez la clé maîtresse.',
  'admin.login.wrongKey': 'Clé maîtresse incorrecte.',
  'admin.login.expired': 'Votre session a expiré. Saisissez de nouveau la clé maîtresse.',

  // Validation
  'admin.validation.titleRequired': 'Le titre ne peut pas être vide.',
  'admin.validation.titleTooLong': '{max} caractères maximum.',
  'admin.validation.bpmRange': 'Saisissez un BPM compris entre {min} et {max}.',
  'admin.validation.offsetRange':
    'Saisissez un nombre entier de millisecondes compris entre 0 et {max}.',
  'admin.validation.fileRequired': 'Choisissez un fichier audio.',
  'admin.validation.fileType': 'Type de fichier non pris en charge. Formats acceptés : {types}.',
  'admin.validation.fileEmpty': 'Le fichier est vide.',
  'admin.validation.fileSize': 'Le fichier est trop volumineux ({max} Mo maximum).',
  'admin.validation.pitchRange': 'Saisissez une valeur comprise entre {min} et {max}.',
  'admin.validation.physics': 'Saisissez une valeur strictement comprise entre 0 et 1.',
  'admin.validation.keymap': 'Certaines touches sont attribuées à plusieurs actions.',

  // Tracks
  'admin.tracks.heading': 'Bibliothèque de morceaux',
  'admin.tracks.description':
    'Toutes les boucles que le jeu peut charger. Les modifications sont enregistrées dès que vous quittez un champ ou appuyez sur Entrée.',
  'admin.tracks.search': 'Rechercher par titre',
  'admin.tracks.searchPlaceholder': 'Rechercher une boucle…',
  'admin.tracks.filterCategory': 'Catégorie',
  'admin.tracks.filterStatus': 'État',
  'admin.tracks.allCategories': 'Toutes les catégories',
  'admin.tracks.status.all': 'Tous les états',
  'admin.tracks.status.enabled': 'Activées',
  'admin.tracks.status.disabled': 'Désactivées',
  'admin.tracks.status.missing': 'Fichier audio manquant',
  'admin.tracks.count': '{shown} sur {count} boucles',
  'admin.tracks.total': '{count} dans la bibliothèque',
  'admin.tracks.clearFilters': 'Effacer les filtres',
  'admin.tracks.showMore': 'Afficher {count} de plus',
  'admin.tracks.empty': 'Aucune boucle ne correspond à ces filtres.',
  'admin.tracks.emptyLibrary':
    'La bibliothèque est vide. Importez une boucle ou synchronisez les fichiers audio.',
  'admin.tracks.col.preview': 'Écouter',
  'admin.tracks.col.title': 'Titre',
  'admin.tracks.col.bpm': 'BPM',
  'admin.tracks.col.category': 'Catégorie',
  'admin.tracks.col.offset': 'Décalage du temps (ms)',
  'admin.tracks.col.enabled': 'Activée',
  'admin.tracks.col.file': 'Fichier audio',
  'admin.tracks.col.actions': 'Actions',
  'admin.tracks.fieldFor': '{field} — {title}',
  'admin.tracks.available': 'Disponible',
  'admin.tracks.availableHint': 'Le fichier audio est sur le serveur.',
  'admin.tracks.missing': 'Manquant',
  'admin.tracks.missingHint':
    'Le fichier audio n’est pas sur le serveur : le jeu ignore cette boucle. Synchronisez les fichiers audio ou importez-la de nouveau.',
  'admin.tracks.origin.catalog': 'Catalogue',
  'admin.tracks.origin.upload': 'Importée',
  'admin.tracks.play': 'Écouter « {title} »',
  'admin.tracks.stop': 'Arrêter l’écoute de « {title} »',
  'admin.tracks.previewFailed': 'Impossible de lire « {title} ».',
  'admin.tracks.saving': 'Enregistrement…',
  'admin.tracks.saved': '« {title} » enregistrée.',
  'admin.tracks.saveFailed': 'Impossible d’enregistrer « {title} », la modification a été annulée.',
  'admin.tracks.delete': 'Supprimer « {title} »',
  'admin.tracks.deleteTitle': 'Supprimer cette boucle ?',
  'admin.tracks.deleteBody':
    '« {title} » sera retirée de la bibliothèque. Cette action est irréversible.',
  'admin.tracks.deleteMatchupsOne': 'Elle est utilisée dans 1 duel, qui sera également supprimé.',
  'admin.tracks.deleteMatchupsMany':
    'Elle est utilisée dans {count} duels, qui seront également supprimés.',
  'admin.tracks.deleteConfirm': 'Supprimer la boucle',
  'admin.tracks.deleted': '« {title} » a été supprimée.',
  'admin.tracks.deleteFailed': 'Impossible de supprimer la boucle.',

  // Upload
  'admin.upload.open': 'Importer une boucle',
  'admin.upload.title': 'Importer une boucle',
  'admin.upload.description': 'Formats acceptés : {types}. Taille maximale : {max} Mo.',
  'admin.upload.file': 'Fichier audio',
  'admin.upload.choose': 'Choisir un fichier',
  'admin.upload.noFile': 'Aucun fichier sélectionné',
  'admin.upload.fileInfo': '{name} · {size} Mo',
  'admin.upload.offsetHint': 'Temps entre le début du fichier et le premier temps fort.',
  'admin.upload.enabled': 'Disponible dans le jeu',
  'admin.upload.submit': 'Importer',
  'admin.upload.submitting': 'Importation…',
  'admin.upload.failed': 'L’importation a échoué.',

  // Media
  'admin.media.label': 'Fichiers audio',
  'admin.media.summary': '{available} fichiers audio disponibles sur {total}',
  'admin.media.missing': '{count} manquants',
  'admin.media.allPresent': 'Tous présents',
  'admin.media.unknown': 'État indisponible',
  'admin.media.sync': 'Synchroniser',
  'admin.media.syncing': 'Synchronisation…',
  'admin.media.syncHint':
    'Télécharge les fichiers du catalogue manquants et vérifie ceux déjà présents sur le serveur.',
  'admin.media.syncStarted': 'Synchronisation audio lancée.',
  'admin.media.syncDone': 'Synchronisation audio terminée.',
  'admin.media.syncFailed': 'Impossible de lancer la synchronisation.',
  'admin.media.lastError': 'Dernière erreur de synchronisation : {message}',

  // Track picker
  'admin.picker.placeholder': 'Rechercher par titre ou BPM…',
  'admin.picker.empty': 'Aucune boucle trouvée.',
  'admin.picker.more': '{count} de plus : continuez à taper pour affiner la liste.',

  // Compatibility
  'admin.compat.playable': 'Jouable : les deux platines peuvent atteindre le même tempo.',
  'admin.compat.playableAt': 'Mixable · {bpm} BPM',
  'admin.compat.playableHint':
    'Les deux platines peuvent atteindre ce tempo avec les faders de pitch.',
  'admin.compat.notMixable': 'Non mixable',
  'admin.compat.notMixableLong':
    'Les joueurs ne pourront pas caler cette paire. Vous pouvez tout de même l’enregistrer.',
  'admin.compat.target': 'BPM cible',
  'admin.compat.deckPitch': 'Pitch platine {n}',
  'admin.compat.bpmDiff': 'Écart de BPM : {value} % · plage de pitch : ±{range} %',
  'admin.compat.reason.same':
    'La même boucle est sur les deux platines. Choisissez deux boucles différentes.',
  'admin.compat.reason.category': 'Au moins une des deux boucles doit être une boucle de batterie.',
  'admin.compat.reason.pitch':
    'Les tempos sont trop éloignés pour une plage de pitch de ±{range} %.',
  'admin.compat.inactive':
    'Utilise une boucle désactivée ou sans fichier audio : le jeu ignore ce duel.',
  'admin.compat.inactiveShort': 'Boucle indisponible',

  // Matchups
  'admin.matchups.heading': 'Duels',
  'admin.matchups.description':
    'Des paires de boucles choisies à la main : laquelle joue sur la platine 1 (gauche) et laquelle sur la platine 2 (droite).',
  'admin.matchups.modeTitle': 'Comment le jeu les utilise',
  'admin.matchups.modeCurrent': 'Mode actuel',
  'admin.matchups.mode.random':
    'Aléatoire : chaque manche tire au sort un duel activé. S’il n’y en a aucun, le jeu associe des boucles compatibles de la bibliothèque.',
  'admin.matchups.mode.sequence':
    'Séquence : les duels activés sont joués dans l’ordre de cette liste, puis on recommence.',
  'admin.matchups.mode.library':
    'Bibliothèque : les duels sont ignorés et le jeu associe toujours des boucles compatibles de toute la bibliothèque.',
  'admin.matchups.libraryWarning': 'Le mode actuel ignore les duels.',
  'admin.matchups.openSettings': 'Changer le mode dans les réglages',
  'admin.matchups.create': 'Nouveau duel',
  'admin.matchups.deck1Track': 'Boucle de la platine 1',
  'admin.matchups.deck2Track': 'Boucle de la platine 2',
  'admin.matchups.swapDecks': 'Inverser les platines',
  'admin.matchups.pickBoth':
    'Choisissez une boucle pour chaque platine pour vérifier qu’elles peuvent être mixées.',
  'admin.matchups.duplicate': 'Ce duel existe déjà.',
  'admin.matchups.enabled': 'Activé',
  'admin.matchups.add': 'Ajouter le duel',
  'admin.matchups.added': 'Duel ajouté.',
  'admin.matchups.addFailed': 'Impossible d’ajouter le duel.',
  'admin.matchups.list': 'Ordre de passage',
  'admin.matchups.listHint':
    'Faites glisser la poignée ou utilisez les flèches pour changer l’ordre.',
  'admin.matchups.count': '{enabled} activés sur {count}',
  'admin.matchups.empty': 'Aucun duel pour l’instant. Créez le premier ci-dessus.',
  'admin.matchups.unknownTrack': 'Boucle inconnue',
  'admin.matchups.drag': 'Déplacer le duel {n}',
  'admin.matchups.moveUp': 'Monter le duel {n}',
  'admin.matchups.moveDown': 'Descendre le duel {n}',
  'admin.matchups.swap': 'Inverser les platines du duel {n}',
  'admin.matchups.toggle': 'Duel {n} activé',
  'admin.matchups.delete': 'Supprimer le duel {n}',
  'admin.matchups.deleteTitle': 'Supprimer ce duel ?',
  'admin.matchups.deleteBody':
    '« {left} » contre « {right} » sera supprimé. Les boucles restent dans la bibliothèque.',
  'admin.matchups.deleteConfirm': 'Supprimer le duel',
  'admin.matchups.deleted': 'Duel supprimé.',
  'admin.matchups.deleteFailed': 'Impossible de supprimer le duel.',
  'admin.matchups.updateFailed': 'Impossible de modifier le duel, la modification a été annulée.',
  'admin.matchups.reorderFailed': 'Impossible d’enregistrer le nouvel ordre, il a été annulé.',
  'admin.matchups.reordered': 'Duel déplacé en position {position}.',

  // Drag and drop (screen readers)
  'admin.dnd.instructions':
    'Pour saisir un duel, appuyez sur Espace ou Entrée. Déplacez-le avec les flèches, puis appuyez sur Espace ou Entrée pour le déposer, ou sur Échap pour annuler.',
  'admin.dnd.picked': 'Duel {n} saisi.',
  'admin.dnd.over': 'Le duel {n} est au-dessus de la position {position}.',
  'admin.dnd.dropped': 'Le duel {n} a été déposé en position {position}.',
  'admin.dnd.cancelled': 'Déplacement annulé.',

  // Settings
  'admin.settings.heading': 'Réglages du jeu',
  'admin.settings.description':
    'Ils s’appliquent à tous les joueurs au prochain chargement du jeu.',
  'admin.settings.mode': 'Choix des morceaux',
  'admin.settings.modeHint': 'Comment le jeu choisit les deux boucles de chaque manche.',
  'admin.settings.default': 'Par défaut',
  'admin.settings.mode.random.title': 'Duel aléatoire',
  'admin.settings.mode.random.desc':
    'Tire au sort un duel activé à chaque manche. Sans duel, associe au hasard des boucles compatibles de la bibliothèque.',
  'admin.settings.mode.sequence.title': 'Duels dans l’ordre',
  'admin.settings.mode.sequence.desc':
    'Joue les duels activés dans l’ordre de l’onglet Duels, puis recommence.',
  'admin.settings.mode.library.title': 'Toute la bibliothèque',
  'admin.settings.mode.library.desc':
    'Ignore les duels et associe au hasard des boucles compatibles de toute la bibliothèque.',
  'admin.settings.pitchRange': 'Plage de pitch (%)',
  'admin.settings.pitchRangeHint':
    'Course des faders de pitch, de {min} à {max} %. Elle détermine aussi quelles boucles peuvent être mixées ensemble.',
  'admin.settings.advanced': 'Avancé : physique des platines',
  'admin.settings.advancedHint':
    'Valeurs comprises entre 0 et 1. Un petit changement a un grand effet.',
  'admin.settings.recordFriction': 'Adhérence du disque',
  'admin.settings.recordFrictionHint':
    'Vitesse à laquelle le disque rattrape le plateau une fois relâché. Plus la valeur est élevée, plus c’est rapide.',
  'admin.settings.platterInertia': 'Inertie du moteur',
  'admin.settings.platterInertiaHint':
    'Lenteur du démarrage et de l’arrêt du plateau avec Marche / Arrêt. Plus la valeur est élevée, plus c’est lent.',
  'admin.settings.platterFriction': 'Frottement du plateau',
  'admin.settings.platterFrictionHint':
    'Vitesse à laquelle le plateau ralentit quand l’alimentation est coupée. Plus la valeur est élevée, plus c’est rapide.',
  'admin.settings.keymap': 'Disposition du clavier par défaut',
  'admin.settings.keymapHint':
    'Les touches de départ de chaque joueur. Chacun peut les modifier dans le jeu ; ses changements sont conservés dans son navigateur.',
  'admin.settings.restoreDefaults': 'Rétablir les valeurs par défaut',
  'admin.settings.unsaved': 'Modifications non enregistrées',
  'admin.settings.upToDate': 'Toutes les modifications sont enregistrées',
  'admin.settings.discard': 'Annuler les modifications',
  'admin.settings.save': 'Enregistrer',
  'admin.settings.saving': 'Enregistrement…',
  'admin.settings.saved': 'Réglages enregistrés.',
  'admin.settings.saveFailed': 'Impossible d’enregistrer les réglages.',
  'admin.settings.invalid': 'Corrigez les champs signalés avant d’enregistrer.',
  // Beat grid
  'admin.grid.label': 'Grille rythmique',
  'admin.grid.status.unchecked': 'Non analysée',
  'admin.grid.status.verified': 'Grille vérifiée',
  'admin.grid.status.corrected': 'Grille corrigée',
  'admin.grid.status.doubtful': 'À vérifier',
  'admin.grid.hint.unchecked': 'L’audio n’a pas encore été analysé.',
  'admin.grid.hint.verified': 'L’audio confirme le BPM et le premier temps fort.',
  'admin.grid.hint.corrected': 'Le BPM ou le premier temps fort a été corrigé d’après l’audio.',
  'admin.grid.hint.doubtful':
    'L’analyse n’a pas pu confirmer la grille. Le mode Niveaux écarte cette boucle jusqu’à votre vérification.',
  'admin.grid.report': 'Dernière analyse : {bpm} BPM mesurés, confiance de {confidence} %.',
  'admin.grid.analysing': 'Analyse…',
  'admin.grid.filter.all': 'Toutes les grilles',
  'admin.grid.filter.unchecked': 'Non analysée',
  'admin.grid.filter.verified': 'Vérifiée',
  'admin.grid.filter.corrected': 'Corrigée',
  'admin.grid.filter.doubtful': 'À vérifier (douteuse)',
  'admin.grid.needReview': '{count} à vérifier',
  'admin.grid.notAnalysed': '{count} non analysées',
  'admin.grid.ok': '{count} vérifiées ou corrigées',
  'admin.grid.showReview': 'Afficher les boucles à vérifier',
  'admin.grid.analyse': 'Analyser la grille de « {title} »',
  'admin.grid.analyseAll': 'Tout analyser ({count})',
  'admin.grid.analyseAllHint':
    'Analyse une à une les boucles disponibles affichées par les filtres actuels.',
  'admin.grid.progress': 'Analyse {done} sur {total}',
  'admin.grid.progressCurrent': 'En cours : « {title} »',
  'admin.grid.progressLabel': 'Analyse de la grille',
  'admin.grid.cancel': 'Annuler l’analyse',
  'admin.grid.cancelling': 'Arrêt après la boucle en cours…',
  'admin.grid.finished':
    'Analyse terminée : {verified} vérifiées, {corrected} corrigées, {doubtful} à vérifier, {failed} en échec.',
  'admin.grid.cancelled':
    'Analyse annulée après {done} sur {total} : {verified} vérifiées, {corrected} corrigées, {doubtful} à vérifier, {failed} en échec.',
  'admin.grid.outcome.verified': 'Grille vérifiée à {bpm} BPM.',
  'admin.grid.outcome.corrected': 'Grille corrigée : {bpm} BPM, premier temps fort à {offset} ms.',
  'admin.grid.outcome.doubtful':
    'La grille n’a pas pu être confirmée : une vérification manuelle est nécessaire.',
  'admin.grid.trackOutcome': '« {title} » : {outcome}',
  'admin.grid.failed': 'Impossible d’analyser « {title} ».',
  'admin.grid.markVerified': 'Marquer comme vérifiée',
  'admin.grid.markVerifiedFor': 'Marquer la grille de « {title} » comme vérifiée',
  'admin.grid.markDoubtful': 'Marquer comme douteuse',
  'admin.grid.markDoubtfulFor': 'Marquer la grille de « {title} » comme douteuse',
  'admin.grid.markedVerified': '« {title} » : grille marquée comme vérifiée.',
  'admin.grid.markedDoubtful': '« {title} » : grille marquée comme à vérifier.',
  'admin.grid.editedHint':
    'Modifiée à la main : contrôlez-la avec l’écoute, puis marquez-la comme vérifiée.',
  'admin.grid.helpTitle': 'Qu’est-ce que la grille rythmique ?',
  'admin.grid.help':
    'Une boucle doit durer exactement un nombre entier de temps et commencer sur son premier temps fort pour que deux platines restent parfaitement calées. L’analyse écoute l’audio pour contrôler le BPM et le premier temps fort, et les corrige quand elle est sûre. Les boucles qu’elle ne peut pas confirmer sont marquées « à vérifier » et écartées du mode Niveaux jusqu’à ce que vous les contrôliez à l’oreille et les marquiez comme vérifiées.',
  'admin.upload.analysing': '« {title} » a été ajoutée à la bibliothèque. Analyse de sa grille…',
  'admin.upload.analysed': '« {title} » a été ajoutée à la bibliothèque. {outcome}',
  'admin.upload.analysisFailed':
    '« {title} » a été ajoutée à la bibliothèque, mais sa grille n’a pas pu être analysée.',
};
