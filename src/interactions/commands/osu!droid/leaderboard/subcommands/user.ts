import { DroidServer } from '@floemia/osu-droid-tools';
import { DroidRXServer } from '@floemia/osu-droid-rx-tools';
import { SlashCommand } from '@structures/core';
import { PaginationRowBuilder, TableBuilder, TableColor } from '@utils/builders';
import { DroidHelper, InteractionHelper } from '@utils/helpers';
import { ContainerBuilder, TextDisplayBuilder } from 'discord.js';

const entries_per_page = 25;
const entries_per_fetch = 50;

interface UserEntry {
  rank: number;
  id: number;
  username: string;
  accuracy: number | null;
  playcount: number;
  value: number;
}

export const user: SlashCommand['run'] = async (client, interaction, strings) => {
  await interaction.deferReply();

  const type = (interaction.options.getString('type') as 'score' | 'pp') ?? 'pp';
  const server = DroidHelper.resolveServer(interaction);
  const cache = new Map<number, UserEntry[]>();

  const rx_entries =
    server == 'rx'
      ? (await DroidRXServer.getUserLeaderboard({ type })).map((droid_user, index) => ({
          rank: index + 1,
          id: droid_user.id,
          username: droid_user.username,
          accuracy: droid_user.statistics.accuracy,
          playcount: droid_user.statistics.playcount,
          value: type == 'pp' ? droid_user.statistics.pp : droid_user.ranked_score,
        }))
      : undefined;

  const fetch_page = async (api_page: number): Promise<UserEntry[]> => {
    if (rx_entries !== undefined) {
      return rx_entries.slice((api_page - 1) * entries_per_fetch, api_page * entries_per_fetch);
    }

    const cached = cache.get(api_page);
    if (cached) return cached;

    const users = await DroidServer.getUserLeaderboard({
      type,
      limit: entries_per_fetch,
      page: api_page,
      region: 'all',
    });

    const entries = users.map((lb_user, index) => ({
      rank: (api_page - 1) * entries_per_fetch + index + 1,
      id: lb_user.id,
      username: lb_user.username,
      accuracy: lb_user.accuracy,
      playcount: lb_user.playcount,
      value: 'pp' in lb_user ? lb_user.pp : lb_user.score,
    }));

    cache.set(api_page, entries);
    return entries;
  };

  const get_page = async (page: number): Promise<UserEntry[]> => {
    const start = page * entries_per_page;
    const api_page = Math.floor(start / entries_per_fetch) + 1;
    const entries = await fetch_page(api_page);
    return entries.slice(start % entries_per_fetch, (start % entries_per_fetch) + entries_per_page);
  };

  const render = async (page: number) => {
    const entries = await get_page(page);
    const next = await get_page(page + 1);
    const accuracies = entries.map((entry) => entry.accuracy);

    const rows: string[][] = [];
    const row_colors: (TableColor | undefined)[][] = [];

    for (const [index, entry] of entries.entries()) {
      const accuracy = accuracies[index];
      rows.push([
        `${entry.rank}`,
        TableBuilder.truncate(entry.username, 20),
        entry.playcount.toLocaleString('en-US'),
        accuracy == null ? '-' : (accuracy * 100).toLocaleString('en-US', { maximumFractionDigits: 2 }),
        entry.value.toLocaleString('en-US', { maximumFractionDigits: 0 }),
      ]);
      row_colors.push(['yellow', 'white', 'white', 'white', 'bold_white']);
    }

    const table = new TableBuilder()
      .setHeaders(['#', 'user', 'pc', 'acc', type])
      .setRows(rows)
      .setOptions({
        align: ['left', 'left', 'right', 'right', 'right'],
        row_colors,
        header_color: 'bold_magenta',
      })
      .build();

    return {
      display: new TextDisplayBuilder().setContent(`\`\`\`ansi\n${table}\n\`\`\``),
      has_next: next.length > 0,
      empty: entries.length == 0,
    };
  };
  const title_header = new ContainerBuilder().addTextDisplayComponents((t) =>
    t.setContent(`### ${strings.commands.leaderboard.global(type, server)}`),
  );

  const row = new PaginationRowBuilder(interaction, async (button, new_page) => {
    const result = await render(new_page);
    row.setLength(new_page + 1 + (result.has_next ? 1 : 0)).setIndex(new_page);

    await button.update({
      components: [title_header, result.display, row],
      flags: 'IsComponentsV2',
    });
  }).setSimple();

  let page = Math.max((interaction.options.getInteger('page') || 1) - 1, 0);
  let initial = await render(page);
  while (initial.empty && page > 0) {
    page--;
    initial = await render(page);
  }
  row.setLength(page + 1 + (initial.has_next ? 1 : 0)).setIndex(page);

  await InteractionHelper.reply(interaction, {
    components: [title_header, initial.display, row],
    flags: 'IsComponentsV2',
  });
};
