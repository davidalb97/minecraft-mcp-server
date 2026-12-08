export interface StoredSound {
  timestamp: number;
  // The registry id the server sent; absent when a packet names the sound inline.
  id?: number;
  // A vanilla sound's name. A modded sound has an id the bot can't name.
  name?: string;
  category: string;
  x: number;
  y: number;
  z: number;
  volume: number;
  pitch: number;
}

// A sound_effect packet (from 1.19.3 its sound is a holder: a registry id,
// or a sound given inline) or a named_sound_effect packet (until 1.19.2).
export interface SoundPacket {
  soundId?: number;
  soundName?: string;
  sound?: { soundId?: number; data?: { soundName?: string } };
  soundCategory: number | string;
  x: number;
  y: number;
  z: number;
  volume: number;
  pitch: number;
}

// Sound sources in protocol order; before 1.19.3 a packet sends the number.
const CATEGORIES = ['master', 'music', 'record', 'weather', 'block', 'hostile', 'neutral', 'player', 'ambient', 'voice'];

export function soundFromPacket(packet: SoundPacket, nameOf: (id: number) => string | undefined): Omit<StoredSound, 'timestamp'> {
  const id = packet.sound?.soundId ?? packet.soundId;
  const name = packet.soundName ?? packet.sound?.data?.soundName ?? (id === undefined ? undefined : nameOf(id));
  const category = typeof packet.soundCategory === 'number'
    ? CATEGORIES[packet.soundCategory] ?? String(packet.soundCategory)
    : packet.soundCategory;
  // Positions are fixed-point, in eighths of a block.
  return { id, name, category, x: packet.x / 8, y: packet.y / 8, z: packet.z / 8, volume: packet.volume, pitch: packet.pitch };
}

const MAX_STORED_SOUNDS = 100;

export class SoundStore {
  private sounds: StoredSound[] = [];

  addSound(sound: Omit<StoredSound, 'timestamp'>): void {
    this.sounds.push({ timestamp: Date.now(), ...sound });
    if (this.sounds.length > MAX_STORED_SOUNDS) {
      this.sounds.shift();
    }
  }

  getRecentSounds(count: number = 10): StoredSound[] {
    if (count <= 0) {
      return [];
    }
    return this.sounds.slice(-count);
  }

  getMaxSounds(): number {
    return MAX_STORED_SOUNDS;
  }
}
