import { SlashCommand } from '@structures/core';
import { DroidServerName } from '@structures/database';
import { DroidHelper, InteractionHelper } from '@utils/helpers';
import { DatabaseManager } from '@utils/managers';
import { SlashCommandBuilder } from 'discord.js';

export const run: SlashCommand['run'] = async (client, interaction, strings) => {
  const server = interaction.options.getString('server', true) as DroidServerName;

  DatabaseManager.setUserDefaultServer(interaction.user, server);
  await InteractionHelper.replyOK(interaction, strings.commands.server.set(server));
};

export const data: SlashCommand['data'] = new SlashCommandBuilder()
  .setName('server')
  .setDescription('sets your default osu!droid server!')
  .setDescriptionLocalization('es-ES', 'establece tu servidor de osu!droid predeterminado!')
  .addStringOption(DroidHelper.getServerOption().setRequired(true));

export const dirname = __dirname;
