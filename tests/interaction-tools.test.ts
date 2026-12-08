import test from 'ava';
import sinon from 'sinon';
import { EventEmitter } from 'events';
import { Vec3 } from 'vec3';
import { registerInteractionTools } from '../src/tools/interaction-tools.js';
import { ToolFactory } from '../src/tool-factory.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { BotConnection } from '../src/bot-connection.js';
import type mineflayer from 'mineflayer';

function setup(mockBot: Partial<mineflayer.Bot>) {
  const mockServer = {
    tool: sinon.stub()
  } as unknown as McpServer;
  const mockConnection = {
    checkConnectionAndReconnect: sinon.stub().resolves({ connected: true })
  } as unknown as BotConnection;
  const factory = new ToolFactory(mockServer, mockConnection);
  registerInteractionTools(factory, () => mockBot as mineflayer.Bot);
  const calls = (mockServer.tool as sinon.SinonStub).getCalls();
  return (name: string) => calls.find(call => call.args[0] === name)!.args[3];
}

function botAt(blockName: string, client = new EventEmitter()) {
  return {
    _client: client,
    entity: { position: new Vec3(0, 64, 0) },
    blockAt: sinon.stub().returns({ name: blockName, position: new Vec3(1, 64, 0) }),
    activateBlock: sinon.stub().resolves(),
    pathfinder: { goto: sinon.stub().resolves() }
  } as unknown as Partial<mineflayer.Bot>;
}

test('use-block reports the window a block opens, modded ones included', async (t) => {
  const client = new EventEmitter();
  const bot = botAt('', client);
  (bot.activateBlock as sinon.SinonStub).callsFake(async () => {
    client.emit('open_window', { windowId: 3, inventoryType: 57, windowTitle: { type: 'string', value: 'Thresher settings' } });
  });

  const result = await setup(bot)('use-block')({ x: 1, y: 64, z: 0 });

  t.true((bot.activateBlock as sinon.SinonStub).calledOnce);
  t.true(result.content[0].text.includes('unknown block at (1, 64, 0)'));
  t.true(result.content[0].text.includes('opened window 3 (type: 57'));
  t.true(result.content[0].text.includes('Thresher settings'));
  t.is(client.listenerCount('open_window'), 0);
});

test('use-block says when no window opens', async (t) => {
  const client = new EventEmitter();
  const bot = botAt('lever', client);

  const result = await setup(bot)('use-block')({ x: 1, y: 64, z: 0, waitMs: 10 });

  t.true(result.content[0].text.includes('Used lever at (1, 64, 0); no window opened'));
  t.is(client.listenerCount('open_window'), 0);
});

test('use-block refuses air', async (t) => {
  const bot = botAt('air');

  const result = await setup(bot)('use-block')({ x: 1, y: 64, z: 0 });

  t.false((bot.activateBlock as sinon.SinonStub).called);
  t.true(result.content[0].text.includes('No block found'));
});

test('use-block walks to a block out of reach', async (t) => {
  const bot = botAt('chest');
  (bot.blockAt as sinon.SinonStub).returns({ name: 'chest', position: new Vec3(10, 64, 0) });

  await setup(bot)('use-block')({ x: 10, y: 64, z: 0, waitMs: 0 });

  t.true((bot.pathfinder!.goto as sinon.SinonStub).calledOnce);
});

test('use-item clicks once by default', async (t) => {
  const bot = {
    heldItem: { name: 'ender_pearl' },
    activateItem: sinon.stub(),
    deactivateItem: sinon.stub()
  } as unknown as Partial<mineflayer.Bot>;

  const result = await setup(bot)('use-item')({});

  t.true((bot.activateItem as sinon.SinonStub).calledOnceWith(false));
  t.false((bot.deactivateItem as sinon.SinonStub).called);
  t.is(result.content[0].text, 'Used ender_pearl');
});

test('use-item names the held item from an open window', async (t) => {
  const slots = new Array(39).fill(null);
  slots[32] = { name: 'golden_apple' };
  const bot = {
    heldItem: null,
    quickBarSlot: 2,
    currentWindow: { hotbarStart: 30, slots },
    activateItem: sinon.stub(),
    deactivateItem: sinon.stub()
  } as unknown as Partial<mineflayer.Bot>;

  const result = await setup(bot)('use-item')({});

  t.is(result.content[0].text, 'Used golden_apple');
});

test('use-item holds use for durationMs, then releases', async (t) => {
  const bot = {
    heldItem: { name: '' },
    activateItem: sinon.stub(),
    deactivateItem: sinon.stub()
  } as unknown as Partial<mineflayer.Bot>;

  const result = await setup(bot)('use-item')({ durationMs: 20 });

  t.true((bot.deactivateItem as sinon.SinonStub).calledOnce);
  t.is(result.content[0].text, 'Used unknown item for 20ms');
});
