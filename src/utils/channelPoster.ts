import {
  ChannelType,
  TextChannel,
  ForumChannel,
  ThreadChannel,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder
} from 'discord.js';

export interface PostOptions {
  /** Nombre del thread si el destino es un canal Forum (máx. 100 chars). */
  threadName: string;
  embeds: EmbedBuilder[];
  components?: ActionRowBuilder<ButtonBuilder>[];
}

/**
 * Publica un mensaje en un canal de texto o en un foro (como nuevo thread),
 * unificando el patrón que arxivFeed usa para canales Forum.
 */
export async function postToChannel(
  channel: TextChannel | ForumChannel,
  opts: PostOptions
): Promise<void> {
  if (channel.type === ChannelType.GuildForum) {
    await (channel as ForumChannel).threads.create({
      name: opts.threadName.slice(0, 100),
      message: { embeds: opts.embeds, components: opts.components },
      autoArchiveDuration: 10080
    });
    return;
  }
  await (channel as TextChannel).send({
    embeds: opts.embeds,
    components: opts.components
  });
}

/**
 * Busca un thread por fragmento de nombre en un foro (activos y archivados).
 */
export async function findForumThreadByName(
  channel: ForumChannel,
  fragment: string
): Promise<ThreadChannel | null> {
  const active = await channel.threads.fetchActive();
  const archived = await channel.threads.fetchArchived({ limit: 100 });
  const all = [...active.threads.values(), ...archived.threads.values()];
  return all.find((t) => t.name.includes(fragment)) || null;
}
