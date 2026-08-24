import {
  Client,
  GatewayIntentBits,
  TextChannel,
  ForumChannel,
  EmbedBuilder,
  ChannelType,
  Events,
  Guild
} from 'discord.js';
import * as dotenv from 'dotenv';
import * as fs from 'fs';
import * as path from 'path';
import { Logger } from '../utils/logger';
import { PROJECT_CATEGORIES, CategoryKey } from '../config/projectCategories';
import { postToChannel, findForumThreadByName } from '../utils/channelPoster';
import { ShowcaseService } from '../services/showcaseService';

dotenv.config();

const BOT_TOKEN = process.env.DISCORD_BOT_TOKEN;
const GUILD_ID = process.env.DISCORD_GUILD_ID;

interface ProjectEntry {
  id: string;
  name: string;
  repo: string;
  category: CategoryKey;
  /** Anula el canal de la categoría (ej. destacados van a #anuncios). */
  channelFragment?: string;
  description: string;
  featured?: boolean;
  owner?: string;
  addedAt: string;
  approvedIn?: string;
  /** Un proyecto retirado deja de vigilarse sin borrarse del registro. */
  retirado?: boolean;
}

interface Release {
  tag: string;
  name: string;
  url: string;
  publishedAt: string;
  notes: string;
}

export class CommunityReleasesService {
  /**
   * Carga el registro de proyectos aprobados (data/projects.json).
   * La entrada al registro es por merge de PR: el registro ES la aprobación.
   */
  public static loadProjects(): ProjectEntry[] {
    const registryPath = path.join(__dirname, '..', '..', 'data', 'projects.json');
    const registry = JSON.parse(fs.readFileSync(registryPath, 'utf-8')) as {
      projects: ProjectEntry[];
    };
    return registry.projects.filter((p) => !p.retirado);
  }

  /**
   * Última release pública de un repo. Null si no hay releases (404).
   * Token opcional: la API pública permite 60 req/h sin token.
   */
  public static async fetchLatestRelease(repo: string): Promise<Release | null> {
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'comunidad-ai-unal-bot'
    };
    const githubToken = process.env.GITHUB_API_TOKEN;
    if (githubToken) {
      headers.Authorization = `Bearer ${githubToken}`;
    }

    const response = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
      headers
    });
    if (response.status === 404) {
      return null;
    }
    if (!response.ok) {
      throw new Error(`GitHub API respondió ${response.status} para ${repo}`);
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
   * Deduplicación sin estado. En canales de texto: si el canal ya menciona la
   * URL de la release, no se vuelve a anunciar. En foros: si ya existe un
   * thread cuyo nombre contiene "<proyecto> <tag>".
   */
  private static async alreadyAnnounced(
    channel: TextChannel | ForumChannel,
    releaseUrl: string,
    threadKey: string
  ): Promise<boolean> {
    if (channel.type === ChannelType.GuildForum) {
      const thread = await findForumThreadByName(channel as ForumChannel, threadKey);
      return thread !== null;
    }
    const recent = await (channel as TextChannel).messages.fetch({ limit: 50 });
    return recent.some(
      (message) =>
        message.content.includes(releaseUrl) ||
        message.embeds.some((embed) =>
          (embed.url || '').includes(releaseUrl) ||
          (embed.description || '').includes(releaseUrl)
        )
    );
  }

  private static resolveChannel(
    guild: Guild,
    fragment: string
  ): TextChannel | ForumChannel | null {
    const found = guild.channels.cache.find((c) => c && c.name.includes(fragment));
    if (!found || !ShowcaseService.isPostableChannel(found.type)) {
      return null;
    }
    return found as TextChannel | ForumChannel;
  }

  /**
   * Vigila todos los proyectos del registro y anuncia las releases nuevas
   * en el canal de su categoría (o el explícito del proyecto).
   */
  public static async watchAllReleases(guildId: string, client: Client): Promise<void> {
    const guild = client.guilds.cache.get(guildId);
    if (!guild) {
      Logger.error(`No se encontró el servidor ${guildId}.`);
      return;
    }

    const projects = CommunityReleasesService.loadProjects();
    Logger.info(`Vigilando releases de ${projects.length} proyecto(s) de la vitrina...`);

    // El panel se refresca en cada corrida: el thread pineado nunca caduca.
    await ShowcaseService.postVitrinaPanel(guild);

    let announced = 0;
    for (const project of projects) {
      try {
        const release = await CommunityReleasesService.fetchLatestRelease(project.repo);
        if (!release) {
          Logger.warn(`[${project.id}] sin releases públicas todavía. Omitido.`);
          continue;
        }

        const fragment = project.channelFragment ?? PROJECT_CATEGORIES[project.category]?.channelFragment;
        if (!fragment) {
          Logger.warn(`[${project.id}] categoría "${project.category}" sin canal definido. Omitido.`);
          continue;
        }
        const channel = CommunityReleasesService.resolveChannel(guild, fragment);
        if (!channel) {
          Logger.warn(`[${project.id}] no se encontró el canal #${fragment}. Omitido.`);
          continue;
        }

        if (
          await CommunityReleasesService.alreadyAnnounced(
            channel,
            release.url,
            `${project.name} ${release.tag}`
          )
        ) {
          Logger.info(`[${project.id}] ${release.tag} ya fue anunciada. Sin duplicados.`);
          continue;
        }

        const route = PROJECT_CATEGORIES[project.category];
        const embed = new EmbedBuilder()
          .setColor(route?.color ?? 0x2563eb)
          .setTitle(`📦 ${project.name} ${release.tag} — ${release.name}`)
          .setURL(release.url)
          .setDescription(
            [
              project.description,
              '',
              release.notes || 'Ver la release para los detalles.'
            ].join('\n')
          )
          .addFields(
            { name: 'Repositorio', value: `github.com/${project.repo}`, inline: false },
            { name: 'Categoría', value: route?.label ?? project.category, inline: true },
            {
              name: 'Publicada',
              value: `<t:${Math.floor(new Date(release.publishedAt).getTime() / 1000)}:R>`,
              inline: true
            }
          )
          .setFooter({
            text: `Vitrina de Proyectos${project.owner ? ` · por ${project.owner}` : ''}`
          })
          .setTimestamp(new Date());

        await postToChannel(channel, {
          threadName: `📦 ${project.name} ${release.tag} — ${release.name}`,
          embeds: [embed]
        });
        announced += 1;
        Logger.success(`[${project.id}] ${release.tag} anunciada en #${fragment}.`);
      } catch (err) {
        Logger.error(`[${project.id}] fallo vigilando ${project.repo}:`, err);
      }
    }

    Logger.info(`Vitrina: ${announced} anuncio(s) nuevo(s), ${projects.length - announced} sin cambios/omitidos.`);
  }
}

// Ejecución autónoma (GitHub Actions cron): vigila todos los proyectos.
if (require.main === module) {
  if (!BOT_TOKEN || !GUILD_ID) {
    Logger.error('Faltan credenciales en las variables de entorno (DISCORD_BOT_TOKEN o DISCORD_GUILD_ID).');
    process.exit(1);
  }

  const client = new Client({ intents: [GatewayIntentBits.Guilds] });

  client.once(Events.ClientReady, async () => {
    Logger.info('Cliente conectado. Vigilando releases de la vitrina...');
    try {
      await CommunityReleasesService.watchAllReleases(GUILD_ID, client);
    } catch (err) {
      Logger.error('Fallo en el proceso de la vitrina:', err);
      process.exitCode = 1;
    } finally {
      client.destroy();
      process.exit();
    }
  });

  client.login(BOT_TOKEN);
}
