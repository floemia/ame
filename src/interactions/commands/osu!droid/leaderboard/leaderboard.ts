import { SlashCommand } from '@structures/core';
import { SlashCommandBuilder } from 'discord.js';
import { beatmap, user } from './subcommands';

export const run: SlashCommand['run'] = async (client, interaction, strings) => {
  const subcommand = interaction.options.getSubcommand();
  switch (subcommand) {
    case 'user':
      return user(client, interaction, strings);
    case 'beatmap':
      return beatmap(client, interaction, strings);
  }
};

export const data: SlashCommand['data'] = new SlashCommandBuilder()
  .setName('leaderboard')
  .setDescription('shows an osu!droid leaderboard!')
  .setDescriptionLocalization('es-ES', 'muestra un leaderboard de osu!droid!')
  .addSubcommand((sub) =>
    sub
      .setName('user')
      .setDescription('shows the global osu!droid user leaderboard!')
      .setDescriptionLocalization('es-ES', 'muestra el leaderboard global de usuarios de osu!droid!')
      .addStringOption((option) =>
        option
          .setName('type')
          .setDescription('the type of leaderboard to show.')
          .setDescriptionLocalization('es-ES', 'el tipo de leaderboard a mostrar.')
          .addChoices({ name: 'score', value: 'score' }, { name: 'pp', value: 'pp' }),
      )
      .addIntegerOption((option) =>
        option
          .setName('page')
          .setDescription('the page to show. defaults to 1.')
          .setDescriptionLocalization('es-ES', 'la página a mostrar. por defecto, 1.')
          .setMinValue(1)
          .setMaxValue(5),
      )
      .addStringOption((option) =>
        option
          .setName('server')
          .setDescription('the osu!droid server to use. defaults to your default server.')
          .setDescriptionLocalization(
            'es-ES',
            'el servidor de osu!droid a usar. por defecto, tu servidor predeterminado.',
          )
          .addChoices({ name: 'osu!droid', value: 'main' }, { name: 'osudroid!relax', value: 'rx' }),
      ),
  )
  .addSubcommand((sub) =>
    sub
      .setName('beatmap')
      .setDescription('shows the leaderboard of a beatmap!')
      .setDescriptionLocalization('es-ES', 'muestra el leaderboard de un beatmap!')
      .addStringOption((option) =>
        option
          .setName('type')
          .setDescription('the type of leaderboard to show.')
          .setDescriptionLocalization('es-ES', 'el tipo de leaderboard a mostrar.')
          .addChoices({ name: 'score', value: 'score' }, { name: 'pp', value: 'pp' }),
      )
      .addStringOption((option) =>
        option
          .setName('beatmap')
          .setDescription('the beatmap URL or ID to retrieve the leaderboard from.')
          .setDescriptionLocalization('es-ES', 'el ID o URL del beatmap del que obtener el leaderboard.'),
      )
      .addIntegerOption((option) =>
        option
          .setName('page')
          .setDescription('the page to show. defaults to 1.')
          .setDescriptionLocalization('es-ES', 'la página a mostrar. por defecto, 1.')
          .setMinValue(1)
          .setMaxValue(5),
      )
      .addStringOption((option) =>
        option
          .setName('server')
          .setDescription('the osu!droid server to use. defaults to your default server.')
          .setDescriptionLocalization(
            'es-ES',
            'el servidor de osu!droid a usar. por defecto, tu servidor predeterminado.',
          )
          .addChoices({ name: 'osu!droid', value: 'main' }, { name: 'osudroid!relax', value: 'rx' }),
      ),
  );

export const dirname = __dirname;
