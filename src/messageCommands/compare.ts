import { AmeError } from '@core';
import { AnyDroidUser } from '@structures/database';
import { MessageCommand } from '@structures/core';
import { ScoreContainerBuilder } from '@utils/builders';
import { DroidHelper } from '@utils/helpers';
import { CacheManager } from '@utils/managers';
import { TextDisplayBuilder } from 'discord.js';

export const data: MessageCommand['data'] = {
  name: 'compare',
  aliases: ['compare', 'c', 'gap', 'mog'],
};

export const run: MessageCommand['run'] = async (client, message, strings, args) => {
  const server = DroidHelper.resolveServer(message.author);
  let beatmap: string | number | null = null;
  let user: AnyDroidUser | null = null;
  if (args[0] && args[0].startsWith('https://osu.ppy.sh')) {
    user = await DroidHelper.getUser(args[1] || message.author, server);
  } else user = await DroidHelper.getUser(args[0] || message.author, server);
  if (!user) return;
  beatmap = DroidHelper.getBeatmapIDFromMessage(message);

  if (message.reference?.messageId) {
    const replied_message = await message.fetchReference().catch(() => undefined);
    if (replied_message) beatmap = DroidHelper.getBeatmapIDFromMessage(replied_message);
  }

  if (!beatmap) beatmap = CacheManager.getChannelBeatmap(message.channel) ?? null;
  if (!beatmap) throw new AmeError(strings.commands.compare.no_cache);

  const map = await DroidHelper.getBeatmap(beatmap);
  if (!map) throw new AmeError(strings.commands.compare.no_map);

  const score = await DroidHelper.compare(user, map, 'pp', server);
  if (!score) throw new AmeError(strings.commands.compare.no_score);

  const text = new TextDisplayBuilder().setContent(strings.commands.compare.success(user));
  const container = await new ScoreContainerBuilder().setPlayer(user, server).setScore(score);

  await message.reply({
    components: [text, container],
    allowedMentions: { repliedUser: false },
    flags: 'IsComponentsV2',
  });

  CacheManager.storeChannelBeatmap(message.channel, map.hash);
};
