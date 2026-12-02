import { adminFr } from './admin/fr.ts';
import type { Messages } from './en.ts';

export const fr: Messages = {
  'app.title': 'Beat Matcher',
  'app.tagline': 'Entraîneur de beatmatching',
  'app.loading': 'Chargement…',
  'app.retry': 'Réessayer',
  'app.close': 'Fermer',
  'app.cancel': 'Annuler',

  'nav.language': 'Langue',
  'nav.keyboard': 'Clavier',
  'nav.menu': 'Menu',
  'nav.modeFreestyle': 'Libre',
  'nav.modeTraining': 'Entraînement',

  'intro.title': 'Affûtez votre beatmatching',
  'intro.lead':
    'Deux boucles de batterie jouent à des vitesses différentes. Accordez leur tempo avec les faders de pitch, puis poussez les disques jusqu’à ce que les temps tombent ensemble.',
  'intro.headphones':
    'Utilisez un casque : la platine 1 joue dans l’oreille gauche, la platine 2 dans la droite.',
  'intro.freestyle': 'Libre',
  'intro.freestyleDesc': 'Amusez-vous avec Auto Match et l’affichage des BPM pour vous aider.',
  'intro.training': 'Entraînement',
  'intro.trainingDesc': 'Sans aide ni BPM. Mixez à l’oreille, puis analysez votre résultat.',
  'intro.loadError': 'Impossible de charger la bibliothèque musicale.',
  'intro.noTracks':
    'Aucun morceau jouable pour l’instant. Ajoutez ou synchronisez des fichiers audio dans le panneau d’administration.',
  'intro.tracksReady': '{count} boucles prêtes',
  'intro.matchupsReady': '{count} duels configurés',

  'deck.name': 'Platine {n}',
  'deck.power': 'Alimentation',
  'deck.startStop': 'Marche / Arrêt',
  'deck.pitch': 'Pitch',
  'deck.volume': 'Volume',
  'deck.loadTrack': 'Autre morceau',
  'deck.loading': 'Chargement…',
  'deck.empty': 'Aucun morceau',
  'deck.bpm': 'BPM',
  'deck.record': 'Disque (glissez pour scratcher)',
  'deck.loadError': 'Impossible de charger ce morceau',

  'mixer.title': 'Table de mixage',
  'mixer.autoMatch': 'Auto Match',
  'mixer.all': 'Tout',
  'mixer.pitch': 'Pitch',
  'mixer.position': 'Position',
  'mixer.showBpms': 'Afficher BPM',
  'mixer.hideBpms': 'Masquer BPM',
  'mixer.level': 'Niveau',

  'training.analyse': 'Analyser',
  'training.retry': 'Réessayer',
  'training.next': 'Boucles suivantes',
  'training.results': 'Résultats',
  'training.bpmDiff': 'Écart de BPM',
  'training.bpmError': 'Erreur de BPM',
  'training.totalMismatch': 'Décalage total',
  'training.beatPeriod': 'Période de dérive',
  'training.infinite': 'Infinie !',
  'training.seconds': '~{value} s',
  'training.ladder': 'Échelle des temps',
  'training.ladderHint':
    'Les points sont les temps de chaque platine ; les barres rouges, l’écart entre eux. Moins de rouge = mix plus serré.',
  'training.inProgress': 'Mixez à l’oreille, puis appuyez sur Analyser.',

  'keys.title': 'Commandes clavier',
  'keys.subtitle':
    'Chaque commande peut être jouée au clavier. Cliquez sur une touche pour la changer ; votre configuration est enregistrée dans ce navigateur.',
  'keys.listening': 'Appuyez sur une touche…',
  'keys.listeningHint': 'Appuyez sur la nouvelle touche, ou Échap pour annuler.',
  'keys.unassigned': '—',
  'keys.change': 'Changer la touche de {action}',
  'keys.clear': 'Retirer la touche',
  'keys.reset': 'Réinitialiser',
  'keys.resetAll': 'Tout réinitialiser',
  'keys.displaced': '{key} a été retirée de « {action} ».',
  'keys.group.deck1': 'Platine 1',
  'keys.group.deck2': 'Platine 2',
  'keys.group.global': 'Général',
  'keys.reserved': 'Cette touche est réservée.',

  'action.power': 'Alimentation',
  'action.startStop': 'Marche / Arrêt',
  'action.pitchDown': 'BPM − (fin)',
  'action.pitchUp': 'BPM + (fin)',
  'action.pitchDownCoarse': 'BPM − (grand pas)',
  'action.pitchUpCoarse': 'BPM + (grand pas)',
  'action.pitchReset': 'Pitch à 0 %',
  'action.brake': 'Retenir le disque (frein)',
  'action.bendBack': 'Retenir le plateau (maintenir)',
  'action.bendForward': 'Pousser le plateau (maintenir)',
  'action.loadTrack': 'Autre morceau',
  'action.volumeDown': 'Volume −',
  'action.volumeUp': 'Volume +',
  'action.mode.freestyle': 'Lancer le mode libre',
  'action.mode.training': 'Lancer l’entraînement',
  'action.match.all': 'Auto match complet',
  'action.match.pitch': 'Auto match du pitch',
  'action.match.position': 'Auto match de la position',
  'action.view.toggleBpm': 'Afficher / masquer les BPM',
  'action.training.analyse': 'Analyser',
  'action.training.retry': 'Réessayer',
  'action.training.next': 'Boucles suivantes',
  'action.app.menu': 'Retour au menu / fermer',
  'action.app.help': 'Commandes clavier',

  'keys.group.active': 'Platine active',
  'action.focus.toggle': 'Changer de platine active',
  'action.focus.deck1': 'Activer la platine 1',
  'action.focus.deck2': 'Activer la platine 2',
  'action.mode.levels': 'Ouvrir les niveaux',
  'deck.active': 'Active',
  'deck.makeActive': 'Activer la platine {n}',
  'deck.reference': 'Référence',
  'deck.bendBack': 'Retenir le plateau',
  'deck.bendForward': 'Pousser le plateau',
  'intro.levels': 'Niveaux',
  'intro.levelsDesc':
    'Apprenez pas à pas : 8 niveaux, de l’accord du tempo jusqu’au niveau maître.',
  'intro.recommended': 'Commencez ici',
  'nav.modeLevels': 'Niveaux',
  'nav.guide': 'Comment caler',
  'levels.title': 'Niveaux',
  'levels.subtitle':
    'Chaque niveau enseigne une compétence. Obtenez au moins une étoile pour débloquer le suivant.',
  'levels.locked': 'Verrouillé',
  'levels.totalStars': '{count} étoiles sur {total}',
  'levels.levelN': 'Niveau {n}',
  'levels.start': 'Commencer le niveau',
  'levels.goals': 'Objectifs',
  'levels.starsTempo': '{stars} erreur de tempo ≤ {bpm} %',
  'levels.starsBoth': '{stars} erreur de tempo ≤ {bpm} % et décalage ≤ {phase} %',
  'levels.timeLimit': 'Temps limite : {seconds} s',
  'levels.controls': 'Vos commandes',
  'levels.controlsDeck2': 'La platine 1 est la référence et reste à 0 %. Vous jouez la platine 2.',
  'levels.controlsBoth': 'Vous pouvez régler les deux platines : Espace change la platine active.',
  'levels.pitchLocked':
    'Les faders de pitch sont bloqués dans ce niveau : poussez ou retenez seulement le plateau.',
  'levels.keys':
    'W / S : BPM + / − · E / D : grands pas · ← / → : pousser le plateau · H : vérifier',
  'levels.noTracks':
    'La bibliothèque ne contient pas encore assez de boucles adaptées à ce niveau.',
  'levels.check': 'Vérifier mon mix',
  'levels.elapsed': '{seconds} s',
  'levels.timeLeft': 'Encore {seconds} s',
  'levels.all': 'Tous les niveaux',
  'levels.howTo': 'Comment caler',
  'levels.brief': 'Explication',
  'levels.passed': 'Niveau réussi !',
  'levels.failed': 'Pas encore',
  'levels.timeUp': 'Temps écoulé !',
  'levels.newBest': 'Nouveau record !',
  'levels.retry': 'Réessayer',
  'levels.next': 'Niveau suivant',
  'levels.tempoError': 'Erreur de tempo',
  'levels.beatMismatch': 'Décalage des temps',
  'levels.target': 'objectif ≤ {value} %',
  'levels.tips': 'Conseils',
  'levels.allDone': 'Vous avez terminé tous les niveaux. Visez maintenant trois étoiles partout !',
  'level.tempo.title': 'Accordez le tempo',
  'level.tempo.summary': 'Amenez la platine 2 exactement au même BPM que la platine 1.',
  'level.tempo.brief':
    'Écoutez les deux boucles. Si les grosses caisses s’éloignent de plus en plus vite, les tempos sont différents. Regardez le BPM sur les deux écrans et utilisez W / S pour régler la platine 2 jusqu’à afficher exactement le même BPM que la platine 1. Inutile d’aligner les temps dans ce niveau.',
  'level.phase.title': 'Alignez les temps',
  'level.phase.summary': 'Même tempo, mais décalé : poussez le plateau.',
  'level.phase.brief':
    'Les deux boucles jouent déjà au même BPM, mais la platine 2 tape entre les temps de la platine 1 (on dirait un galop). Maintenez → pour pousser la platine 2 ou ← pour la retenir, jusqu’à ce que les grosses caisses tombent ensemble. Les touches brèves font des corrections fines ; en maintenant plus longtemps, vous poussez plus fort.',
  'level.tempoPhase.title': 'Tempo et temps',
  'level.tempoPhase.summary': 'Accordez le BPM, puis alignez les temps.',
  'level.tempoPhase.brief':
    'Faites maintenant les deux. D’abord accordez le BPM avec W / S (regardez les écrans), puis alignez les temps avec ← / →. Si les temps se séparent à nouveau, le tempo n’est pas encore exact : corrigez par petites touches W / S et réalignez.',
  'level.blind.title': 'À l’oreille',
  'level.blind.summary': 'Le même défi, sans affichage des BPM.',
  'level.blind.brief':
    'Les écrans sont éteints : servez-vous de vos oreilles. Écoutez quelle grosse caisse arrive en premier. Si la platine 2 arrive de plus en plus tôt, elle est plus rapide : appuyez sur S. Si elle arrive de plus en plus tard, appuyez sur W. Quand la dérive s’arrête, alignez les temps avec ← / →.',
  'level.bigJumps.title': 'Grands écarts',
  'level.bigJumps.summary': 'Grandes différences de tempo : il faut les deux platines.',
  'level.bigJumps.brief':
    'Les boucles sont écartées de 6 à 15 %, plus qu’un seul fader de pitch ne peut couvrir. Rapprochez les deux platines du milieu : Espace change la platine active (ou touchez une platine). Puis alignez les temps.',
  'level.drumVsMelody.title': 'Batterie contre mélodie',
  'level.drumVsMelody.summary': 'Calez une boucle mélodique sur une batterie.',
  'level.drumVsMelody.brief':
    'La platine 2 joue un arpège au lieu d’une batterie : la pulsation est dans les notes. Repérez la première note de chaque groupe et calez-la sur la grosse caisse de la platine 1.',
  'level.timeAttack.title': 'Contre la montre',
  'level.timeAttack.summary': '45 secondes pour verrouiller le mix.',
  'level.timeAttack.brief':
    'Les mêmes compétences, mais vous avez 45 secondes. À la fin du temps, votre mix est vérifié automatiquement ; appuyez sur H avant si vous êtes satisfait.',
  'level.master.title': 'Maître',
  'level.master.summary': '30 secondes, les deux platines, objectifs très serrés.',
  'level.master.brief':
    'Grands écarts de tempo, sans écrans, 30 secondes et des objectifs très stricts. Voilà ce qu’on ressent en mixant devant une salle pleine.',
  'hint.perfect': 'Parfait : les deux platines sont calées.',
  'hint.tempoFaster':
    'La platine {n} est {bpm} BPM trop rapide : appuyez sur {key} environ {steps} fois.',
  'hint.tempoSlower':
    'La platine {n} est {bpm} BPM trop lente : appuyez sur {key} environ {steps} fois.',
  'hint.tempoFasterCoarse':
    'La platine {n} est {bpm} BPM trop rapide : appuyez {coarse} fois sur {coarseKey}, puis environ {steps} fois sur {key}.',
  'hint.tempoSlowerCoarse':
    'La platine {n} est {bpm} BPM trop lente : appuyez {coarse} fois sur {coarseKey}, puis environ {steps} fois sur {key}.',
  'hint.phaseLate':
    'Les temps de la platine {n} arrivent {ms} ms en retard : touchez {key} pour la pousser.',
  'hint.phaseEarly':
    'Les temps de la platine {n} arrivent {ms} ms en avance : touchez {key} pour la retenir.',
  'guide.title': 'Comment caler deux morceaux',
  'guide.intro':
    'Caler (beatmatching), c’est faire jouer deux morceaux au même tempo avec leurs temps qui tombent ensemble. En cinq étapes :',
  'guide.step1':
    'Choisissez une référence. La platine 1 continue telle quelle ; vous réglez la platine 2.',
  'guide.step2':
    'Accordez le tempo. Si les grosses caisses s’éloignent, une platine est plus rapide. Montez (W) ou baissez (S) le BPM de la platine active jusqu’à ce que la dérive cesse.',
  'guide.step3':
    'Alignez les temps. À tempo égal, poussez (→) ou retenez (←) le plateau jusqu’à ce que les deux grosses caisses frappent ensemble : on n’entend plus qu’une grosse caisse, plus forte.',
  'guide.step4':
    'Affinez. Si elles se séparent lentement à nouveau, il manque un peu de tempo : une petite correction W / S, puis réalignez.',
  'guide.step5':
    'Écoutez. Un casque aide : la platine 1 joue dans l’oreille gauche et la platine 2 dans la droite. Baissez un volume pour entendre l’autre seule.',
  'guide.keys':
    'Touches : W / S BPM · E / D grands pas · ← / → pousser · ↓ retenir le disque · Espace changer de platine · H vérifier · ² toutes les commandes',

  'category.drum': 'Batterie',
  'category.arpeggio': 'Arpège',

  'error.generic': 'Une erreur est survenue.',
  'error.network': 'Erreur réseau. Le serveur est-il démarré ?',

  ...adminFr,
};
