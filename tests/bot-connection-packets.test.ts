import test from 'ava';
import sinon from 'sinon';
import { EventEmitter } from 'events';
import mineflayer from 'mineflayer';
import { BotConnection } from '../src/bot-connection.js';

const at = { x: 8, y: 16, z: -24, volume: 1, pitch: 1 };

function connectFakeBot(version: string) {
  const client = new EventEmitter();
  const fakeBot = Object.assign(new EventEmitter(), { _client: client, version, currentWindow: null as unknown });
  const createBot = sinon.stub(mineflayer, 'createBot').returns(fakeBot as unknown as mineflayer.Bot);
  const onSound = sinon.stub();
  try {
    new BotConnection({ host: 'localhost', port: 25565, username: 'bot' }, { onLog: () => {}, onChatMessage: () => {}, onSound }).connect();
  } finally {
    createBot.restore();
  }
  return { client, onSound, bot: fakeBot };
}

// Ids a Fabric 1.21.3 server sent: picking up an item (780), and a modded
// sound (1636, one past vanilla's last). minecraft-data numbers 1.21.3's
// sounds from 1 and 1.20.4's from 0.
test('the connection names sounds by registry id, whichever base minecraft-data uses', (t) => {
  const modern = connectFakeBot('1.21.3');
  modern.client.emit('sound_effect', { sound: { soundId: 780 }, soundCategory: 'player', ...at });
  modern.client.emit('sound_effect', { sound: { soundId: 1636 }, soundCategory: 'ambient', ...at });
  const older = connectFakeBot('1.20.4');
  older.client.emit('sound_effect', { sound: { soundId: 0 }, soundCategory: 'neutral', ...at });

  t.is(modern.onSound.firstCall.args[0].name, 'entity.item.pickup');
  t.is(modern.onSound.secondCall.args[0].name, undefined);
  t.is(modern.onSound.secondCall.args[0].id, 1636);
  t.is(older.onSound.firstCall.args[0].name, 'entity.allay.ambient_with_item');
});

test('the connection gives an unknown window type a slot count before mineflayer sees it', (t) => {
  const { client } = connectFakeBot('1.21.3');
  const seen: unknown[] = [];
  client.on('open_window', (packet: { slotCount?: number }) => seen.push(packet.slotCount));

  client.emit('open_window', { windowId: 1, inventoryType: 25, windowTitle: 'Thresher settings' });

  t.deepEqual(seen, [0]);
});

test('the connection fixes a guessed window\'s inventory range when its items arrive', (t) => {
  const { client, bot } = connectFakeBot('1.21.3');
  const guessed = { id: 1, inventoryStart: 0, inventoryEnd: 36, hotbarStart: 27 };
  const chest = { id: 2, inventoryStart: 27, inventoryEnd: 63, hotbarStart: 54 };

  bot.currentWindow = guessed;
  client.emit('window_items', { windowId: 1, items: new Array(39).fill(null) });
  bot.currentWindow = chest;
  client.emit('window_items', { windowId: 2, items: new Array(63).fill(null) });

  t.deepEqual(guessed, { id: 1, inventoryStart: 3, inventoryEnd: 39, hotbarStart: 30 });
  t.deepEqual(chest, { id: 2, inventoryStart: 27, inventoryEnd: 63, hotbarStart: 54 });
});
