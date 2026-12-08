import { z } from "zod";
import mineflayer from 'mineflayer';
import { ToolFactory } from '../tool-factory.js';
import { MessageStore } from '../message-store.js';
import { SoundStore } from '../sound-store.js';

export function registerChatTools(factory: ToolFactory, getBot: () => mineflayer.Bot, messageStore: MessageStore): void {
  factory.registerTool(
    "send-chat",
    "Send a chat message in-game",
    {
      message: z.string().describe("Message to send in chat")
    },
    async ({ message }) => {
      const bot = getBot();
      bot.chat(message);
      return factory.createResponse(`Sent message: "${message}"`);
    }
  );

  factory.registerTool(
    "read-chat",
    "Get recent chat messages from players",
    {
      count: z.number().optional().describe("Number of recent messages to retrieve (default: 10, max: 100)")
    },
    async ({ count = 10 }) => {
      const maxCount = Math.min(count, messageStore.getMaxMessages());
      const messages = messageStore.getRecentMessages(maxCount);

      if (messages.length === 0) {
        return factory.createResponse("No chat messages found");
      }

      let output = `Found ${messages.length} chat message(s):\n\n`;
      messages.forEach((msg, index) => {
        const timestamp = new Date(msg.timestamp).toISOString();
        output += `${index + 1}. ${timestamp} - ${msg.username}: ${msg.content}\n`;
      });

      return factory.createResponse(output);
    }
  );
}

export function registerSoundTools(factory: ToolFactory, soundStore: SoundStore): void {
  factory.registerTool(
    "read-sounds",
    "Get recent sounds the bot heard, with the registry id the server sent; only vanilla sounds have a name",
    {
      count: z.number().optional().describe("Number of recent sounds to retrieve (default: 10, max: 100)")
    },
    async ({ count = 10 }) => {
      const sounds = soundStore.getRecentSounds(Math.min(count, soundStore.getMaxSounds()));

      if (sounds.length === 0) {
        return factory.createResponse("No sounds heard");
      }

      let output = `Heard ${sounds.length} sound(s):\n\n`;
      sounds.forEach((sound, index) => {
        const timestamp = new Date(sound.timestamp).toISOString();
        const id = sound.id === undefined ? '' : `sound id ${sound.id}`;
        const what = [sound.name, id].filter(Boolean).join(', ');
        output += `${index + 1}. ${timestamp} - ${what} [${sound.category}] at (${sound.x}, ${sound.y}, ${sound.z}), volume ${sound.volume}, pitch ${sound.pitch}\n`;
      });

      return factory.createResponse(output);
    }
  );
}
