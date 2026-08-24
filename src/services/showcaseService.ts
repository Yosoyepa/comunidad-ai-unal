import {
  Guild,
  TextChannel,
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

/**
 * Servicio de la Vitrina de Proyectos: panel permanente en #showcase-proyectos
 * que explica cómo postular y enlaza al Issue Form.
 *
 * El panel usa un marcador interno (VITRINA-PANEL-1): si ya existe, se EDITA;
 * nunca se borran mensajes de terceros del canal.
 */
export class ShowcaseService {
  private static readonly MARKER = 'VITRINA-PANEL-1';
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
    const channel = channels.find(
      (c) => c && c.name.includes(ShowcaseService.CHANNEL_FRAGMENT)
    );
    if (
      !channel ||
      (channel.type !== ChannelType.GuildText &&
        channel.type !== ChannelType.GuildAnnouncement)
    ) {
      Logger.warn(`No se encontró el canal #${ShowcaseService.CHANNEL_FRAGMENT} para el panel de la vitrina.`);
      return;
    }
    const target = channel as TextChannel;

    const registry = ShowcaseService.loadRegistry();
    const activos = registry.projects.filter((p) => !p.retirado);

    const embed = new EmbedBuilder()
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

    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setLabel('🏗️ Postular mi proyecto')
        .setStyle(ButtonStyle.Link)
        .setURL(ShowcaseService.ISSUE_FORM_URL)
    );

    const existing = await ShowcaseService.findPanelMessage(target);
    if (existing) {
      await existing.edit({ embeds: [embed], components: [row] });
      Logger.success('Panel de la vitrina actualizado en #showcase-proyectos (editado, sin duplicados).');
      return;
    }

    await target.send({ embeds: [embed], components: [row] });
    Logger.success('Panel de la vitrina publicado en #showcase-proyectos.');
  }

  /**
   * Busca el mensaje del panel por su marcador (en el footer del embed o el contenido).
   */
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
}
