import type { ActionId, ActiveActionName, DeckActionName, DeckId } from '@beatmatcher/shared';
import { PITCH_COARSE_STEP, PITCH_FINE_STEP, VOLUME_STEP } from '../game/deck.ts';
import type { GameController } from '../game/game.ts';

export type KeyPhase = 'down' | 'up';

function deckAction(
  game: GameController,
  deckId: DeckId,
  name: DeckActionName,
  phase: KeyPhase,
): boolean {
  const deck = game.decks[deckId];
  if (!game.playing) return false;
  // in a level, the reference deck cannot be touched
  if (!game.controllableDecks.includes(deckId) && name !== 'volumeUp' && name !== 'volumeDown') {
    return phase === 'down';
  }

  if (phase === 'up') {
    if (name === 'brake') deck.release();
    else if (name === 'bendBack' || name === 'bendForward') deck.setBend(0);
    else return false;
    return true;
  }

  switch (name) {
    case 'power':
      deck.togglePower();
      break;
    case 'startStop':
      deck.toggleMotor();
      break;
    case 'pitchDown':
      deck.nudgePitch(-PITCH_FINE_STEP);
      break;
    case 'pitchUp':
      deck.nudgePitch(PITCH_FINE_STEP);
      break;
    case 'pitchDownCoarse':
      deck.nudgePitch(-PITCH_COARSE_STEP);
      break;
    case 'pitchUpCoarse':
      deck.nudgePitch(PITCH_COARSE_STEP);
      break;
    case 'pitchReset':
      deck.setPitch(1);
      break;
    case 'brake':
      deck.hold();
      break;
    case 'bendBack':
      deck.setBend(-1);
      break;
    case 'bendForward':
      deck.setBend(1);
      break;
    case 'loadTrack':
      void game.newTrack(deckId);
      break;
    case 'volumeDown':
      deck.nudgeVolume(-VOLUME_STEP);
      break;
    case 'volumeUp':
      deck.nudgeVolume(VOLUME_STEP);
      break;
  }
  return true;
}

const ACTIVE_TO_DECK: Record<ActiveActionName, DeckActionName> = {
  pitchUp: 'pitchUp',
  pitchDown: 'pitchDown',
  pitchUpCoarse: 'pitchUpCoarse',
  pitchDownCoarse: 'pitchDownCoarse',
  pitchReset: 'pitchReset',
  bendBack: 'bendBack',
  bendForward: 'bendForward',
  brake: 'brake',
  startStop: 'startStop',
};

/**
 * Executes a keyboard action. Returns true when the action did something in the current
 * state (so the key press can be swallowed).
 */
export function performAction(game: GameController, action: ActionId, phase: KeyPhase): boolean {
  const [scope, name] = action.split('.') as [string, string];
  if (scope === 'deck1' || scope === 'deck2') {
    return deckAction(game, scope, name as DeckActionName, phase);
  }
  if (scope === 'active') {
    return deckAction(game, game.state.activeDeck, ACTIVE_TO_DECK[name as ActiveActionName], phase);
  }
  if (phase === 'up') return false;

  switch (action) {
    case 'focus.toggle':
      if (!game.playing) return false;
      game.toggleActiveDeck();
      return true;
    case 'focus.deck1':
    case 'focus.deck2':
      if (!game.playing) return false;
      game.setActiveDeck(action === 'focus.deck1' ? 'deck1' : 'deck2');
      return true;
    case 'mode.levels':
      game.openLevels();
      return game.state.screen === 'levels';
    case 'mode.freestyle':
      void game.start('freestyle');
      return game.state.screen === 'intro';
    case 'mode.training':
      void game.start('training');
      return game.state.screen === 'intro';
    case 'match.all':
      game.autoMatchAll();
      return game.autoMatchAvailable;
    case 'match.pitch':
      game.autoMatchPitch();
      return game.autoMatchAvailable;
    case 'match.position':
      game.autoMatchPosition();
      return game.autoMatchAvailable;
    case 'view.toggleBpm':
      game.toggleBpms();
      return game.state.screen === 'freestyle';
    case 'training.analyse':
      game.analyse();
      return true;
    case 'training.retry':
      game.retry();
      return true;
    case 'training.next':
      void game.next();
      return true;
    case 'app.menu':
      if (game.state.keymapOpen) game.setKeymapOpen(false);
      else if (game.state.guideOpen) game.setGuideOpen(false);
      else if (game.state.briefing) game.openBriefing(null);
      else if (game.state.screen === 'level' || game.state.screen === 'levelResult') {
        game.backToLevels();
      } else game.backToMenu();
      return true;
    case 'app.help':
      game.setKeymapOpen(!game.state.keymapOpen);
      return true;
    default:
      return false;
  }
}
