import { z } from "zod";
import mineflayer from 'mineflayer';
import pathfinderPkg from 'mineflayer-pathfinder';
const { goals } = pathfinderPkg;
import { Vec3 } from 'vec3';
import { ToolFactory } from '../tool-factory.js';
import { coerceCoordinates } from './coordinate-utils.js';

// Survival reach is 4.5 blocks from the eyes; stay a little inside it.
const REACH = 4;

interface OpenWindowPacket {
  windowId: number;
  inventoryType: unknown;
  windowTitle: unknown;
}

// A title is a JSON string before 1.20.3 and NBT from then on: a plain string
// tag, or a compound for styled text.
function titleText(title: unknown): string {
  if (typeof title === 'string') return title;
  const tag = title as { type?: string; value?: unknown } | null;
  return tag?.type === 'string' ? String(tag.value) : JSON.stringify(title);
}

export function registerInteractionTools(factory: ToolFactory, getBot: () => mineflayer.Bot): void {
  factory.registerTool(
    "use-block",
    "Use (right-click) the block at the specified position, e.g. to open a container or press a button; reports any window it opens",
    {
      x: z.coerce.number().describe("X coordinate"),
      y: z.coerce.number().describe("Y coordinate"),
      z: z.coerce.number().describe("Z coordinate"),
      waitMs: z.number().int().min(0).optional().describe("How long to wait for a window to open (default: 1000)")
    },
    async ({ x, y, z, waitMs = 1000 }: { x: number; y: number; z: number; waitMs?: number }) => {
      ({ x, y, z } = coerceCoordinates(x, y, z));

      const bot = getBot();
      const blockPos = new Vec3(x, y, z).floored();
      const block = bot.blockAt(blockPos);

      if (!block || block.name === 'air') {
        return factory.createResponse(`No block found at position (${blockPos.x}, ${blockPos.y}, ${blockPos.z})`);
      }

      if (bot.entity.position.distanceTo(blockPos.offset(0.5, 0.5, 0.5)) > REACH) {
        await bot.pathfinder.goto(new goals.GoalNear(blockPos.x, blockPos.y, blockPos.z, 2));
      }

      // The raw packet, not mineflayer's windowOpen: mineflayer can't build a
      // window of a type its registry doesn't know (any modded menu), and then
      // never emits windowOpen.
      let onOpen: ((packet: OpenWindowPacket) => void) | undefined;
      const opened = new Promise<OpenWindowPacket | null>((resolve) => {
        onOpen = resolve;
        bot._client.once('open_window', onOpen);
        setTimeout(() => resolve(null), waitMs);
      });

      // Modded blocks have no name in the bot's registry.
      const name = block.name || 'unknown block';
      try {
        await bot.activateBlock(block);
        const window = await opened;
        const where = `${name} at (${blockPos.x}, ${blockPos.y}, ${blockPos.z})`;
        if (!window) {
          return factory.createResponse(`Used ${where}; no window opened`);
        }
        return factory.createResponse(
          `Used ${where}; opened window ${window.windowId} (type: ${String(window.inventoryType)}, title: ${titleText(window.windowTitle)})`
        );
      } finally {
        bot._client.removeListener('open_window', onOpen!);
      }
    }
  );

  factory.registerTool(
    "use-item",
    "Use (right-click) the held item; hold it for durationMs to eat, drink or draw a bow",
    {
      offHand: z.boolean().optional().describe("Use the off-hand item instead (default: false)"),
      durationMs: z.number().int().min(0).optional().describe("How long to hold use, e.g. 2000 to finish eating (default: 0, a single click)")
    },
    async ({ offHand = false, durationMs = 0 }: { offHand?: boolean; durationMs?: number }) => {
      const bot = getBot();
      // With a window open, mineflayer copies its slots into bot.inventory
      // (and heldItem) only when it closes; the hotbar is in the window too.
      const window = bot.currentWindow;
      const item = offHand
        ? bot.inventory.slots[45]
        : window ? window.slots[window.hotbarStart + bot.quickBarSlot] : bot.heldItem;
      // Modded items have no name in the bot's registry.
      const name = item ? (item.name || 'unknown item') : 'empty hand';

      bot.activateItem(offHand);
      if (durationMs > 0) {
        await new Promise(resolve => setTimeout(resolve, durationMs));
        bot.deactivateItem();
        return factory.createResponse(`Used ${name} for ${durationMs}ms`);
      }
      return factory.createResponse(`Used ${name}`);
    }
  );
}
