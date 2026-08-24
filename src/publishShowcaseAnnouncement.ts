import { Client, GatewayIntentBits } from 'discord.js';
import * as dotenv from 'dotenv';
import { ShowcaseService } from './services/showcaseService';
import { Logger } from './utils/logger';

dotenv.config();

const BOT_TOKEN = process.env.DISCORD_BOT_TOKEN;
const GUILD_ID = process.env.DISCORD_GUILD_ID;

if (!BOT_TOKEN || !GUILD_ID) {
  Logger.error('Faltan variables de entorno DISCORD_BOT_TOKEN o DISCORD_GUILD_ID.');
  process.exit(1);
}

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages]
});

client.once('ready', async () => {
  Logger.info(`Conectado como ${client.user?.tag}. Publicando anuncio oficial de la vitrina...`);
  try {
    const guild = await client.guilds.fetch(GUILD_ID);
    if (guild) {
      await ShowcaseService.postShowcaseAnnouncement(guild, true);
    }
  } catch (error) {
    Logger.error('Error publicando el anuncio:', error);
  } finally {
    client.destroy();
    process.exit(0);
  }
});

client.login(BOT_TOKEN);
