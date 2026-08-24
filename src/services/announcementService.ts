import { 
  Client, 
  Guild, 
  TextChannel, 
  NewsChannel, 
  EmbedBuilder, 
  ActionRowBuilder, 
  ButtonBuilder, 
  ButtonStyle, 
  ChannelType,
  Message
} from 'discord.js';
import * as fs from 'fs';
import * as path from 'path';
import { Logger } from '../utils/logger';

export interface ScheduledAnnouncement {
  id: string;
  channelId: string;
  channelName: string;
  title: string;
  message: string;
  mention?: string; // '@everyone' | '@here' | 'ninguna'
  color?: string; // 'verde' | 'dorado' | 'azul' | 'purpura' | 'rojo'
  buttonText?: string;
  buttonUrl?: string;
  imageUrl?: string;
  authorTag: string;
  authorId: string;
  targetTimestamp: number;
  createdAt: string;
}

export const ANNOUNCEMENT_COLORS: Record<string, number> = {
  verde: 0x00A859,    // Verde UNAL
  dorado: 0xF1C40F,   // Oro / Prestigio
  azul: 0x3498DB,     // Azul IA
  purpura: 0x9B59B6,  // Púrpura Tecnológico
  rojo: 0xE74C3C      // Rojo Alerta
};

export class AnnouncementService {
  private static queueFilePath = path.join(process.cwd(), 'data', 'announcements_queue.json');
  private static schedulerInterval: NodeJS.Timeout | null = null;

  private static ensureDataDir(): void {
    const dir = path.dirname(this.queueFilePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (!fs.existsSync(this.queueFilePath)) {
      fs.writeFileSync(this.queueFilePath, JSON.stringify({ queue: [] }, null, 2), 'utf-8');
    }
  }

  private static loadQueue(): ScheduledAnnouncement[] {
    this.ensureDataDir();
    try {
      const data = JSON.parse(fs.readFileSync(this.queueFilePath, 'utf-8'));
      return data.queue || [];
    } catch (err) {
      Logger.error('Error cargando cola de anuncios:', err);
      return [];
    }
  }

  private static saveQueue(queue: ScheduledAnnouncement[]): void {
    this.ensureDataDir();
    try {
      fs.writeFileSync(this.queueFilePath, JSON.stringify({ queue }, null, 2), 'utf-8');
    } catch (err) {
      Logger.error('Error guardando cola de anuncios:', err);
    }
  }

  /**
   * Construye el Embed visual para el anuncio.
   */
  public static buildAnnouncementEmbed(options: {
    title: string;
    message: string;
    color?: string;
    imageUrl?: string;
    authorTag: string;
  }): EmbedBuilder {
    const colorHex = ANNOUNCEMENT_COLORS[options.color?.toLowerCase() || 'verde'] || 0x00A859;

    // Procesar saltos de línea literales (\n) si vienen en el string
    const formattedMessage = options.message.replace(/\\n/g, '\n');

    const embed = new EmbedBuilder()
      .setTitle(options.title)
      .setDescription(formattedMessage)
      .setColor(colorHex)
      .setFooter({ text: `Comunicado Oficial • Publicado por ${options.authorTag}` })
      .setTimestamp(new Date());

    if (options.imageUrl && options.imageUrl.startsWith('http')) {
      embed.setImage(options.imageUrl);
    }

    return embed;
  }

  /**
   * Construye la fila de botón opcional si se suministró URL y texto.
   */
  public static buildButtonRow(
    buttonText?: string,
    buttonUrl?: string
  ): ActionRowBuilder<ButtonBuilder> | undefined {
    if (!buttonText || !buttonUrl || !buttonUrl.startsWith('http')) {
      return undefined;
    }

    return new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setLabel(buttonText.slice(0, 80))
        .setStyle(ButtonStyle.Link)
        .setURL(buttonUrl)
    );
  }

  /**
   * Envía un anuncio inmediatamente a un canal de texto o anuncios.
   */
  public static async sendAnnouncementDirect(
    channel: TextChannel | NewsChannel,
    options: {
      title: string;
      message: string;
      mention?: string;
      color?: string;
      buttonText?: string;
      buttonUrl?: string;
      imageUrl?: string;
      authorTag: string;
    }
  ): Promise<Message> {
    const embed = this.buildAnnouncementEmbed(options);
    const buttonRow = this.buildButtonRow(options.buttonText, options.buttonUrl);

    let contentString = '';
    if (options.mention === '@everyone') {
      contentString = '@everyone';
    } else if (options.mention === '@here') {
      contentString = '@here';
    }

    const payload: any = {
      embeds: [embed]
    };

    if (contentString) {
      payload.content = contentString;
    }

    if (buttonRow) {
      payload.components = [buttonRow];
    }

    const sentMessage = await channel.send(payload);
    Logger.success(`Anuncio "${options.title}" enviado exitosamente a #${channel.name} por ${options.authorTag}`);
    return sentMessage;
  }

  /**
   * Programa un anuncio para que se envíe en el futuro.
   */
  public static scheduleAnnouncement(options: {
    channelId: string;
    channelName: string;
    title: string;
    message: string;
    mention?: string;
    color?: string;
    buttonText?: string;
    buttonUrl?: string;
    imageUrl?: string;
    authorTag: string;
    authorId: string;
    delayMinutes: number;
  }): ScheduledAnnouncement {
    const queue = this.loadQueue();
    const id = `anc_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const targetTimestamp = Date.now() + options.delayMinutes * 60 * 1000;

    const newAnnouncement: ScheduledAnnouncement = {
      id,
      channelId: options.channelId,
      channelName: options.channelName,
      title: options.title,
      message: options.message,
      mention: options.mention,
      color: options.color,
      buttonText: options.buttonText,
      buttonUrl: options.buttonUrl,
      imageUrl: options.imageUrl,
      authorTag: options.authorTag,
      authorId: options.authorId,
      targetTimestamp,
      createdAt: new Date().toISOString()
    };

    queue.push(newAnnouncement);
    this.saveQueue(queue);

    Logger.info(`Anuncio "${options.title}" programado con éxito (ID: ${id}) para dentro de ${options.delayMinutes} minutos.`);
    return newAnnouncement;
  }

  /**
   * Obtiene todos los anuncios programados pendientes.
   */
  public static getScheduledAnnouncements(): ScheduledAnnouncement[] {
    return this.loadQueue();
  }

  /**
   * Cancela un anuncio programado por su ID.
   */
  public static cancelAnnouncement(id: string): boolean {
    const queue = this.loadQueue();
    const initialLen = queue.length;
    const filtered = queue.filter((a) => a.id !== id);

    if (filtered.length < initialLen) {
      this.saveQueue(filtered);
      Logger.info(`Anuncio programado ${id} cancelado.`);
      return true;
    }
    return false;
  }

  /**
   * Procesa la cola de anuncios pendientes y emite los que hayan llegado a su hora objetivo.
   */
  public static async processQueue(client: Client): Promise<number> {
    const queue = this.loadQueue();
    if (queue.length === 0) return 0;

    const now = Date.now();
    const dueAnnouncements = queue.filter((a) => a.targetTimestamp <= now);
    const remaining = queue.filter((a) => a.targetTimestamp > now);

    if (dueAnnouncements.length === 0) return 0;

    Logger.info(`Procesando ${dueAnnouncements.length} anuncio(s) programado(s)...`);
    let sentCount = 0;

    for (const ann of dueAnnouncements) {
      try {
        const channel = await client.channels.fetch(ann.channelId);
        if (
          channel &&
          (channel.type === ChannelType.GuildText || channel.type === ChannelType.GuildAnnouncement)
        ) {
          await this.sendAnnouncementDirect(channel as TextChannel | NewsChannel, {
            title: ann.title,
            message: ann.message,
            mention: ann.mention,
            color: ann.color,
            buttonText: ann.buttonText,
            buttonUrl: ann.buttonUrl,
            imageUrl: ann.imageUrl,
            authorTag: ann.authorTag
          });
          sentCount += 1;
        } else {
          Logger.warn(`No se pudo encontrar o acceder al canal #${ann.channelName} (${ann.channelId}) para el anuncio programado ${ann.id}.`);
        }
      } catch (err) {
        Logger.error(`Error enviando anuncio programado ${ann.id}:`, err);
      }
    }

    this.saveQueue(remaining);
    return sentCount;
  }

  /**
   * Inicia el ciclo en segundo plano que verifica anuncios programados cada 30 segundos.
   */
  public static startScheduler(client: Client): void {
    if (this.schedulerInterval) {
      clearInterval(this.schedulerInterval);
    }

    Logger.info('[AnnouncementService] Planificador de anuncios programados iniciado (polling: 30s).');
    this.schedulerInterval = setInterval(async () => {
      try {
        await this.processQueue(client);
      } catch (err) {
        Logger.error('Error en el ciclo del planificador de anuncios:', err);
      }
    }, 30 * 1000);
  }
}
