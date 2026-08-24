import {
  Guild,
  TextChannel,
  ForumChannel,
  EmbedBuilder,
  ChannelType,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  Message
} from 'discord.js';
import * as fs from 'fs';
import * as path from 'path';
import { Logger } from '../utils/logger';
import { PROJECT_CATEGORIES, CategoryKey } from '../config/projectCategories';
import { findForumThreadByName } from '../utils/channelPoster';

/**
 * Servicio de la Vitrina de Proyectos: panel permanente que explica cómo
 * postular proyectos y enlaza al Issue Form.
 *
 * En canales de texto el panel es un mensaje con marcador (VITRINA-PANEL-1):
 * si ya existe, se EDITA. En foros (#showcase-proyectos) es un thread pineado
 * cuyo mensaje inicial se edita. Nunca se borran mensajes de terceros.
 */
export class ShowcaseService {
  private static readonly MARKER = 'VITRINA-PANEL-1';
  private static readonly THREAD_NAME = '🏗️ Vitrina de Proyectos — Cómo postular';
  private static readonly ISSUE_FORM_URL =
    'https://github.com/Yosoyepa/comunidad-ai-unal/issues/new?template=postular-proyecto.yml';
  private static readonly CHANNEL_FRAGMENT = 'showcase-proyectos';

  private static loadRegistry(): { projects: Array<{ name: string; category: CategoryKey; retirado?: boolean }> } {
    const registryPath = path.join(__dirname, '..', '..', 'data', 'projects.json');
    return JSON.parse(fs.readFileSync(registryPath, 'utf-8'));
  }

  /**
   * Publica (o actualiza) el panel de la vitrina en #showcase-proyectos.
   */
  public static async postVitrinaPanel(guild: Guild): Promise<void> {
    const channels = await guild.channels.fetch();
    const found = channels.find(
      (c) => c && c.name.includes(ShowcaseService.CHANNEL_FRAGMENT)
    );
    if (!found) {
      Logger.warn(`No se encontró el canal #${ShowcaseService.CHANNEL_FRAGMENT} para el panel de la vitrina.`);
      return;
    }

    const embed = ShowcaseService.buildPanelEmbed();

    if (found.type === ChannelType.GuildForum) {
      await ShowcaseService.upsertForumPanel(found as ForumChannel, embed);
      return;
    }
    if (
      found.type === ChannelType.GuildText ||
      found.type === ChannelType.GuildAnnouncement
    ) {
      await ShowcaseService.upsertTextPanel(found as TextChannel, embed);
      return;
    }
    Logger.warn(`#${ShowcaseService.CHANNEL_FRAGMENT} no es un canal de texto ni foro (tipo ${found.type}).`);
  }

  private static buildPanelEmbed(): EmbedBuilder {
    const registry = ShowcaseService.loadRegistry();
    const activos = registry.projects.filter((p) => !p.retirado);

    return new EmbedBuilder()
      .setColor(0xf59e0b)
      .setTitle('🏗️ Vitrina de Proyectos de la Comunidad')
      .setDescription(
        [
          `**${activos.length} proyecto${activos.length === 1 ? '' : 's'} en la vitrina** — descubre lo que construye esta comunidad y añade el tuyo.`,
          '',
          '**Cómo funciona**',
          '1️⃣ Postula tu proyecto con el botón de abajo (Issue Form en GitHub).',
          '2️⃣ El equipo de moderación revisa la postulación.',
          '3️⃣ Al aprobarse, el bot anuncia **cada nueva release** en el canal de su categoría.'
        ].join('\n')
      )
      .addFields(
        {
          name: '🗂️ Categorías y canales',
          value: (Object.entries(PROJECT_CATEGORIES) as Array<[CategoryKey, typeof PROJECT_CATEGORIES[CategoryKey]]>)
            .map(([, route]) => `• ${route.label} → \`#${route.channelFragment}\``)
            .join('\n'),
          inline: false
        },
        {
          name: '📋 Reglas',
          value: [
            '• Repo **público** con al menos **una release** publicada.',
            '• **Un proyecto activo por miembro**.',
            '• Debes ser owner/maintainer (o tener autorización explícita).',
            '• Retiro en cualquier momento: etiqueta `retirado` en tu issue.'
          ].join('\n'),
          inline: false
        },
        {
          name: '⭐ Proyectos actuales',
          value: activos.length
            ? activos.map((p) => `• **${p.name}** — ${PROJECT_CATEGORIES[p.category]?.label ?? p.category}`).join('\n')
            : 'Sé el primero. El panel se actualiza con cada aprobación.',
          inline: false
        }
      )
      .setFooter({ text: `${ShowcaseService.MARKER} · Vitrina de Proyectos · Comunidad AI` })
      .setTimestamp(new Date());
  }

  private static buildPostularRow(): ActionRowBuilder<ButtonBuilder> {
    return new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setLabel('🏗️ Postular mi proyecto')
        .setStyle(ButtonStyle.Link)
        .setURL(ShowcaseService.ISSUE_FORM_URL)
    );
  }

  /**
   * Foro: el panel es un thread pineado; se des-archiva, edita y re-pinea.
   */
  private static async upsertForumPanel(
    channel: ForumChannel,
    embed: EmbedBuilder
  ): Promise<void> {
    const existing = await findForumThreadByName(channel, 'Vitrina de Proyectos');
    if (existing) {
      if (existing.archived) {
        await existing.setArchived(false);
      }
      const starter = await existing.fetchStarterMessage();
      if (starter) {
        await starter.edit({ embeds: [embed], components: [ShowcaseService.buildPostularRow()] });
        await existing.pin();
        Logger.success('Panel de la vitrina actualizado en el foro (thread editado y pineado).');
        return;
      }
    }

    const thread = await channel.threads.create({
      name: ShowcaseService.THREAD_NAME,
      message: {
        embeds: [embed],
        components: [ShowcaseService.buildPostularRow()]
      },
      autoArchiveDuration: 10080
    });
    await thread.pin();
    Logger.success(`Panel de la vitrina publicado como thread pineado en #${channel.name}.`);
  }

  /**
   * Canal de texto: mensaje con marcador; se edita si existe.
   */
  private static async upsertTextPanel(
    channel: TextChannel,
    embed: EmbedBuilder
  ): Promise<void> {
    const existing = await ShowcaseService.findPanelMessage(channel);
    if (existing) {
      await existing.edit({
        embeds: [embed],
        components: [ShowcaseService.buildPostularRow()]
      });
      Logger.success('Panel de la vitrina actualizado (editado, sin duplicados).');
      return;
    }
    await channel.send({
      embeds: [embed],
      components: [ShowcaseService.buildPostularRow()]
    });
    Logger.success('Panel de la vitrina publicado.');
  }

  private static async findPanelMessage(channel: TextChannel): Promise<Message | null> {
    const recent = await channel.messages.fetch({ limit: 50 });
    const found = recent.find(
      (message) =>
        message.author.bot &&
        (message.content.includes(ShowcaseService.MARKER) ||
          message.embeds.some((embed) =>
            (embed.footer?.text || '').includes(ShowcaseService.MARKER)
          ))
    );
    return found || null;
  }

  /** Tipos de canal donde la vitrina puede publicar. */
  public static isPostableChannel(type: ChannelType): boolean {
    return (
      type === ChannelType.GuildText ||
      type === ChannelType.GuildAnnouncement ||
      type === ChannelType.GuildForum
    );
  }
}
