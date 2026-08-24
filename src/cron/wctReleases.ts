import {
  Client,
  GatewayIntentBits,
  TextChannel,
  EmbedBuilder,
  ChannelType,
  Events
} from 'discord.js';
import * as dotenv from 'dotenv';
import { Logger } from '../utils/logger';

dotenv.config();

const BOT_TOKEN = process.env.DISCORD_BOT_TOKEN;
const GUILD_ID = process.env.DISCORD_GUILD_ID;

const WCT_REPO = 'Yosoyepa/write-check-trust';
const GITHUB_API = `https://api.github.com/repos/${WCT_REPO}/releases/latest`;
const ANNOUNCEMENTS_CHANNEL_FRAGMENT = 'anuncios';

interface WctRelease {
  tag: string;
  name: string;
  url: string;
  publishedAt: string;
  notes: string;
}

export class WctReleasesService {
  /**
   * Obtiene la última release pública de WCT desde la API de GitHub.
   * El token es opcional (la API pública permite 60 req/h sin token).
   */
  public static async fetchLatestRelease(): Promise<WctRelease | null> {
    Logger.info(`Consultando última release de ${WCT_REPO}...`);
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'comunidad-ai-unal-bot'
    };
    const githubToken = process.env.GITHUB_API_TOKEN;
    if (githubToken) {
      headers.Authorization = `Bearer ${githubToken}`;
    }

    const response = await fetch(GITHUB_API, { headers });
    if (response.status === 404) {
      Logger.warn('No hay releases públicas de WCT todavía.');
      return null;
    }
    if (!response.ok) {
      throw new Error(`GitHub API respondió ${response.status}`);
    }

    const data = (await response.json()) as {
      tag_name: string;
      name: string | null;
      html_url: string;
      published_at: string;
      body: string | null;
    };

    return {
      tag: data.tag_name,
      name: data.name || data.tag_name,
      url: data.html_url,
      publishedAt: data.published_at,
      notes: (data.body || '').slice(0, 900)
    };
  }

  /**
   * Deduplicación sin estado: si el canal ya menciona la URL de la release,
   * no se vuelve a anunciar.
   */
  private static async alreadyAnnounced(
    channel: TextChannel,
    releaseUrl: string
  ): Promise<boolean> {
    const recent = await channel.messages.fetch({ limit: 50 });
    return recent.some(
      (message) =>
        message.content.includes(releaseUrl) ||
        message.embeds.some((embed) =>
          (embed.url || '').includes(releaseUrl) ||
          (embed.description || '').includes(releaseUrl)
        )
    );
  }

  /**
   * Publica (si es nueva) la última release de WCT en #anuncios.
   */
  public static async postReleaseToDiscord(
    guildId: string,
    client: Client
  ): Promise<void> {
    const release = await WctReleasesService.fetchLatestRelease();
    if (!release) {
      return;
    }

    const guild = client.guilds.cache.get(guildId);
    if (!guild) {
      Logger.error(`No se encontró el servidor ${guildId}.`);
      return;
    }
    const channels = await guild.channels.fetch();
    const announcementsChannel = channels.find(
      (c) => c && c.name.includes(ANNOUNCEMENTS_CHANNEL_FRAGMENT)
    );
    if (
      !announcementsChannel ||
      (announcementsChannel.type !== ChannelType.GuildText &&
        announcementsChannel.type !== ChannelType.GuildAnnouncement)
    ) {
      Logger.warn(`No se encontró el canal de anuncios (#${ANNOUNCEMENTS_CHANNEL_FRAGMENT}).`);
      return;
    }
    const target = announcementsChannel as TextChannel;

    if (await WctReleasesService.alreadyAnnounced(target, release.url)) {
      Logger.info(`La release ${release.tag} ya fue anunciada. Sin duplicados.`);
      return;
    }

    const embed = new EmbedBuilder()
      .setColor(0x2563eb)
      .setTitle(`🛡️ WCT ${release.tag} — ${release.name}`)
      .setURL(release.url)
      .setDescription(
        [
          'Nueva versión de **Write, Check, Trust**, el harness open-source que',
          'verifica el código generado por IA con gates ejecutables.',
          '',
          release.notes || 'Ver la release para los detalles.'
        ].join('\n')
      )
      .addFields(
        { name: 'Repositorio', value: `github.com/${WCT_REPO}`, inline: false },
        {
          name: 'Publicada',
          value: `<t:${Math.floor(new Date(release.publishedAt).getTime() / 1000)}:R>`,
          inline: true
        }
      )
      .setFooter({ text: 'WCT · Write, Check, Trust' })
      .setTimestamp(new Date());

    await target.send({ embeds: [embed] });
    Logger.success(`Anuncio de ${release.tag} publicado en #${ANNOUNCEMENTS_CHANNEL_FRAGMENT}.`);
  }

  /**
   * Anuncio oficial de presentación de WCT para la comunidad (one-shot con --announce).
   */
  public static async postOfficialAnnouncement(
    guildId: string,
    client: Client
  ): Promise<void> {
    const guild = client.guilds.cache.get(guildId);
    if (!guild) {
      Logger.error(`No se encontró el servidor ${guildId}.`);
      return;
    }
    const channels = await guild.channels.fetch();
    const announcementsChannel = channels.find(
      (c) => c && c.name.includes(ANNOUNCEMENTS_CHANNEL_FRAGMENT)
    );
    if (!announcementsChannel) {
      Logger.warn(`No se encontró el canal #${ANNOUNCEMENTS_CHANNEL_FRAGMENT}.`);
      return;
    }
    const target = announcementsChannel as TextChannel;

    const recent = await target.messages.fetch({ limit: 50 });
    if (recent.some((message) => message.content.includes('WCT-OFICIAL-1'))) {
      Logger.info('El anuncio oficial de WCT ya existe. Sin duplicados.');
      return;
    }

    const intro = new EmbedBuilder()
      .setColor(0x2563eb)
      .setTitle('🛡️ WCT — Write, Check, Trust · Anuncio oficial')
      .setURL(`https://github.com/${WCT_REPO}`)
      .setDescription(
        [
          '**¿Cansado de pagar suscripciones premium para confiar en lo que genera tu IA?**',
          '',
          'WCT es un harness open-source (MIT) que convierte cualquier repo Python en una',
          'fortaleza de verificación para código generado por agentes: **el gate no sabe',
          'qué modelo escribió el código — solo decide si cumple el contrato.** Modelo',
          'barato + WCT = código confiable sin pagar de más. Deja que el gate verifique,',
          'no tu factura.',
          '',
          '`WCT-OFICIAL-1`'
        ].join('\n')
      )
      .addFields(
        {
          name: '¿Qué hace?',
          value: [
            '• 34+ gates ejecutables en 4 tiers: lint, tipos, tests, mutación diferencial,',
            '  complejidad cognitiva, DRY estructural, límites de arquitectura, secretos, CVEs.',
            '• Hooks fail-closed: el agente no puede cerrar el turno con el árbol en rojo',
            '  (ni saltarse los checks con --no-verify).',
            '• Lock de integridad: cambiar la gobernanza exige aprobación humana explícita.',
            '• Ratchets: la calidad solo puede subir, nunca bajar.'
          ].join('\n')
        },
        {
          name: 'Empezar (3 líneas)',
          value: '```bash\ngit clone https://github.com/Yosoyepa/write-check-trust\ncd write-check-trust && make bootstrap\nuv run wct gate --tier commit```'
        }
      )
      .setFooter({ text: 'WCT 1.0.0-beta.1 · beta declarada · MIT' })
      .setTimestamp(new Date());

    const historia = new EmbedBuilder()
      .setColor(0x1e40af)
      .setTitle('La historia (y por qué funciona)')
      .setDescription(
        [
          'WCT nació de un agente loopado: un bot quedó atrapado buscando identificadores',
          'inexistentes porque un hook lo bloqueaba sin salida. Ese deadlock se convirtió',
          'en la v0.4.0 (válvulas anti-deadlock), el feedback del piloto en `wct adopt`',
          '(ciclo de vida para repos que vendean el harness), y hoy es **1.0.0-beta.1**.',
          '',
          'La prueba de que funciona: el harness ha bloqueado a sus propios agentes, a',
          'modelos externos **y a su mantenedor** (por formato — humillante pero honesto).',
          'Nadie queda por encima del exit code — esa es toda la tesis.'
        ].join('\n')
      )
      .addFields(
        {
          name: 'Enlaces',
          value: [
            `• [Repositorio](https://github.com/${WCT_REPO})`,
            '• [Release 1.0.0-beta.1](https://github.com/Yosoyepa/write-check-trust/releases/tag/v1.0.0-beta.1)',
            '• [Estado verificable](https://github.com/Yosoyepa/write-check-trust/blob/main/docs/STATUS.md)'
          ].join('\n')
        }
      )
      .setFooter({ text: 'Únete a construir con modelos baratos y verificación dura.' })
      .setTimestamp(new Date());

    await target.send({
      content: '@everyone — les presento WCT, el proyecto en el que he estado trabajando 🛡️',
      embeds: [intro, historia]
    });
    Logger.success('Anuncio oficial de WCT publicado.');
  }
}

// Ejecución autónoma: sin flags vigila releases; con --announce publica el
// anuncio oficial de presentación (one-shot, deduplicado).
if (require.main === module) {
  if (!BOT_TOKEN || !GUILD_ID) {
    Logger.error('Faltan credenciales en las variables de entorno (DISCORD_BOT_TOKEN o DISCORD_GUILD_ID).');
    process.exit(1);
  }

  const official = process.argv.includes('--announce');

  const client = new Client({ intents: [GatewayIntentBits.Guilds] });

  client.once(Events.ClientReady, async () => {
    Logger.info(
      official
        ? 'Cliente conectado. Publicando anuncio oficial de WCT...'
        : 'Cliente conectado. Vigilando releases de WCT...'
    );
    try {
      if (official) {
        await WctReleasesService.postOfficialAnnouncement(GUILD_ID, client);
      } else {
        await WctReleasesService.postReleaseToDiscord(GUILD_ID, client);
      }
    } catch (err) {
      Logger.error('Fallo en el proceso de WCT:', err);
      process.exitCode = 1;
    } finally {
      client.destroy();
      process.exit();
    }
  });

  client.login(BOT_TOKEN);
}
