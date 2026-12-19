import { AmeError } from '@core';
import { DroidServer } from '@floemia/osu-droid-tools';
import { DroidRXServer } from '@floemia/osu-droid-rx-tools';
import { SlashCommand } from '@structures/core';
import { MapLeaderboardContainerBuilder, PaginationRowBuilder } from '@utils/builders';
import { DroidHelper, InteractionHelper } from '@utils/helpers';
import { CacheManager } from '@utils/managers';

export const beatmap: SlashCommand['run'] = async (client, interaction, strings) => {
  await interaction.deferReply();

  const type = (interaction.options.getString('type') as 'score' | 'pp') ?? 'score';
  const server = DroidHelper.resolveServer(interaction);
  const map = await DroidHelper.getBeatmap(interaction);
  if (!map) throw new AmeError(strings.commands.compare.no_map);
  if (type == 'pp' && map.approved != 1) throw new AmeError(strings.commands.leaderboard.ranked_only);

  const rx_leaderboard = server == 'rx' ? await DroidRXServer.getMapLeaderboard(map) : undefined;
  rx_leaderboard?.sort((a, b) => (type == 'pp' ? (b.pp ?? 0) - (a.pp ?? 0) : b.total_score - a.total_score));

  const leaderboard =
    rx_leaderboard ?? (await DroidServer.getMapLeaderboard({ beatmapOrHash: map, order: type, user: 0 })).leaderboard;

  const builder = new MapLeaderboardContainerBuilder()
    .setType(type)
    .setLanguage(strings)
    .setBeatmap(map)
    .setScores(leaderboard);

  CacheManager.storeChannelBeatmap(interaction.channel!, map.hash);

  if (leaderboard.length == 0) {
    await InteractionHelper.reply(interaction, {
      components: [builder.setPage(0)],
      flags: 'IsComponentsV2',
    });
    return;
  }

  const page = Math.min(Math.max((interaction.options.getInteger('page') || 1) - 1, 0), builder.pages - 1);

  const row = new PaginationRowBuilder(interaction, async (button, new_page) => {
    await button.update({
      components: [builder.setPage(new_page), row],
      flags: 'IsComponentsV2',
    });
  })
    .setSimple()
    .setLength(builder.pages)
    .setIndex(page);

  await InteractionHelper.reply(interaction, {
    components: [builder.setPage(page), row],
    flags: 'IsComponentsV2',
  });
};
