import test from 'ava';
import sinon from 'sinon';
import { registerSoundTools } from '../src/tools/chat-tools.js';
import { ToolFactory } from '../src/tool-factory.js';
import { SoundStore, soundFromPacket } from '../src/sound-store.js';
import type { BotConnection } from '../src/bot-connection.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

function readSounds(store: SoundStore) {
  const mockServer = {
    tool: sinon.stub()
  } as unknown as McpServer;
  const mockConnection = {
    checkConnectionAndReconnect: sinon.stub().resolves({ connected: true })
  } as unknown as BotConnection;
  registerSoundTools(new ToolFactory(mockServer, mockConnection), store);
  return (mockServer.tool as sinon.SinonStub).getCalls().find(call => call.args[0] === 'read-sounds')!.args[3];
}

const at = { x: 8, y: 16, z: -24, volume: 1, pitch: 1 };

test('read-sounds says when nothing was heard', async (t) => {
  const result = await readSounds(new SoundStore())({});

  t.is(result.content[0].text, 'No sounds heard');
});

test('read-sounds lists vanilla sounds by name and id, modded ones by id', async (t) => {
  const store = new SoundStore();
  store.addSound({ id: 780, name: 'entity.item.pickup', category: 'player', x: 1, y: 2, z: 3, volume: 0.2, pitch: 1.5 });
  store.addSound({ id: 1636, category: 'ambient', x: 4, y: 5, z: 6, volume: 1, pitch: 1 });

  const text = (await readSounds(store)({})).content[0].text;

  t.true(text.includes('Heard 2 sound(s)'));
  t.true(text.includes('entity.item.pickup, sound id 780 [player] at (1, 2, 3), volume 0.2, pitch 1.5'));
  t.true(text.includes('sound id 1636 [ambient] at (4, 5, 6), volume 1, pitch 1'));
});

test('sound store keeps the most recent 100', (t) => {
  const store = new SoundStore();
  for (let i = 0; i < 120; i++) {
    store.addSound({ id: i, category: 'master', x: 0, y: 0, z: 0, volume: 1, pitch: 1 });
  }

  const sounds = store.getRecentSounds(200);

  t.is(sounds.length, 100);
  t.is(sounds[0].id, 20);
});

test('soundFromPacket reads a registry id before 1.19.3, with a numbered category', (t) => {
  const sound = soundFromPacket({ soundId: 5, soundCategory: 8, ...at }, (id) => id === 5 ? 'ambient.cave' : undefined);

  t.deepEqual(sound, { id: 5, name: 'ambient.cave', category: 'ambient', x: 1, y: 2, z: -3, volume: 1, pitch: 1 });
});

test('soundFromPacket reads a holder id from 1.19.3, leaving a modded one unnamed', (t) => {
  const sound = soundFromPacket({ sound: { soundId: 1636 }, soundCategory: 'ambient', ...at }, () => undefined);

  t.is(sound.id, 1636);
  t.is(sound.name, undefined);
  t.is(sound.category, 'ambient');
});

test('soundFromPacket reads sounds named inline', (t) => {
  const named = soundFromPacket({ soundName: 'chatsounds:chat.medium.crawling', soundCategory: 8, ...at }, () => 'wrong');
  const inline = soundFromPacket({ sound: { data: { soundName: 'chatsounds:chat.medium.crawling' } }, soundCategory: 'ambient', ...at }, () => 'wrong');

  t.is(named.name, 'chatsounds:chat.medium.crawling');
  t.is(named.id, undefined);
  t.is(inline.name, 'chatsounds:chat.medium.crawling');
});
