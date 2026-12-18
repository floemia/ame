import { client } from '@base';
import consola from 'consola';
import { AmeError } from '@core';
import { ResponseStrings } from '@localization';
import { CacheManager, DatabaseManager } from '@utils/managers';
import { ColorHelper, InteractionHelper, LocalizationHelper } from '@utils/helpers';
import {
  APIContainerComponent,
  ChatInputCommandInteraction,
  CommandInteraction,
  ComponentType,
  ContainerBuilder,
  Message,
  SlashCommandStringOption,
  User,
} from 'discord.js';
import {
  RankedStatus,
  MapInfo,
  BeatmapDecoder,
  OsuAPIRequestBuilder,
  OsuAPIResponse,
  Modes,
  ModMap,
} from '@rian8337/osu-base';
import { DroidScore, DroidServer, DroidUser } from '@floemia/osu-droid-tools';
import { DroidRXScore, DroidRXServer, DroidRXUser } from '@floemia/osu-droid-rx-tools';
import { AnyDroidScore, AnyDroidUser, DroidServerName, getUserServer } from '@structures/database';

/**
 * Helps with osu!droid related operations.
 */
export abstract class DroidHelper {
  /**
   * Returns an osu!droid server option that can be added to a command.
   */
  static getServerOption(): SlashCommandStringOption {
    return new SlashCommandStringOption()
      .setName('server')
      .setDescription('the osu!droid server to use. defaults to your default server.')
      .setDescriptionLocalization('es-ES', 'el servidor de osu!droid a usar. por defecto, tu servidor predeterminado.')
      .addChoices({ name: 'osu!droid', value: 'main' }, { name: 'osudroid!relax', value: 'rx' });
  }

  /**
   * Returns the osu!droid server of an interaction or user.
   *
   * The `server` option of the interaction takes priority, followed by the user's default server.
   * @param input The interaction or Discord user.
   */
  static resolveServer(input: User | CommandInteraction): DroidServerName {
    if (input instanceof ChatInputCommandInteraction) {
      const option = input.options.getString('server');
      if (option == 'main' || option == 'rx') return option;
      return this.resolveServer(input.user);
    }
    return DatabaseManager.getUserDefaultServer(input instanceof User ? input : input.user);
  }

  /**
   * Returns a `DroidUser` based on the provided input.
   * @param input A `ChatInputCommandInteraction`, a `string` or a `number` representing the UID or the username.
   * @param server The osu!droid server to get the user from. Defaults to the user's default server.
   */
  static async getUser(
    input: User | CommandInteraction | string | number,
    server?: DroidServerName,
  ): Promise<AnyDroidUser> {
    const strings = LocalizationHelper.getLocaleStrings(input instanceof CommandInteraction ? input.locale : 'en-US');
    const resolved_server =
      server ?? (input instanceof User || input instanceof CommandInteraction ? this.resolveServer(input) : 'main');

    if (input instanceof User || input instanceof CommandInteraction) {
      const uid_or_username = this.resolveUser(input, resolved_server);
      const user =
        resolved_server == 'rx' ? await DroidRXUser.get(uid_or_username) : await DroidUser.get(uid_or_username);
      if (!user) throw new AmeError(strings.user_dne);
      return user;
    }

    // input is mention of user (<@19812492>)
    if (typeof input == 'string' && input.startsWith('<@')) {
      const user = await client.users.fetch(input.replace(/\D/g, ''));
      if (!user) throw new AmeError('invalid discord user!!');
      return this.getUser(user, resolved_server);
    }
    const user =
      resolved_server == 'rx'
        ? await DroidRXUser.get(input as string | number)
        : await DroidUser.get(input as string | number);
    if (!user) throw new AmeError(strings.user_dne);
    return user;
  }

  /**
   * Returns a full string representation of an osu!droid user.
   * @param user An instance of `DroidUser`.
   * @param flagInMiddle Replaces the countrycode in the rank section with an emoji if true.
   * @returns 🇵🇾  floemiauwu・18,525.1pp (#1・PY #1)
   */
  static userToFullString(user: AnyDroidUser, flagInMiddle: boolean = false): string {
    const hasCountry = user.country ? true : false;
    const flag = hasCountry ? `:flag_${user.country?.toLowerCase()}:` : client.config.emojis.unknown_flag;
    const username = user.username;
    const pp_string = user.statistics.pp.toLocaleString('en-US', { maximumFractionDigits: 2 });
    const rank = user.statistics.rank.global.toLocaleString('en-US', { maximumFractionDigits: 2 });
    const rank_country = hasCountry
      ? user.statistics.rank.country!.toLocaleString('en-US', { maximumFractionDigits: 2 })
      : '';

    return flagInMiddle
      ? `${username}・${pp_string}pp (#${rank}${hasCountry ? `・${flag}  #${rank_country}` : ''})`
      : `${flag}  ${username}・${pp_string}pp (#${rank}${hasCountry ? `・${user.country?.toUpperCase()} #${rank_country}` : ''})`;
  }

  /**
   * Returns a string representation of an osu!droid user.
   * @param user An instance of `DroidUser`.
   * @returns 🇵🇾  **floemiauwu**
   */
  static userToString(user: AnyDroidUser): string {
    const hasCountry = user.country ? true : false;
    const flag = hasCountry ? `:flag_${user.country}:` : client.config.emojis.unknown_flag;
    const username = user.username;
    return `${flag}  **${username}**`;
  }

  /**
   * Returns the current level of the user.
   * @param score
   * @author Original by Rian8337
   * @see {@link https://github.com/Rian8337/Mahiru/blob/e116c36785cc180e4f576c30cb47de43137d0d61/src/utils/helpers/ScoreHelper.ts#L124}
   */
  static calculateProfileLevel(user: AnyDroidUser) {
    const score = user.statistics.total_score;
    const calculateScoreRequirement = (level: number): number => {
      return Math.round(
        level <= 100
          ? ((5000 / 3) * (4 * Math.pow(level, 3) - 3 * Math.pow(level, 2) - level) +
              1.25 * Math.pow(1.8, level - 60)) /
              1.128
          : 23875169174 + 15000000000 * (level - 100),
      );
    };

    let level = 1;

    while (calculateScoreRequirement(level + 1) <= score) {
      ++level;
    }

    const nextLevelReq = calculateScoreRequirement(level + 1) - calculateScoreRequirement(level);
    const curLevelReq = score - calculateScoreRequirement(level);
    level += curLevelReq / nextLevelReq;

    return level;
  }

  /**
   * Creates a container, response from the command `/link` if it succeeds.
   * @param user The `DroidUser` this Discord account was linked to.
   * @param strings The localized `ResponseStrings`.
   */
  static createLinkContainer(user: AnyDroidUser, strings: ResponseStrings): ContainerBuilder {
    const container = new ContainerBuilder()
      .setAccentColor(ColorHelper.hexToNumber(client.config.colors.ok))
      .addSectionComponents((s) =>
        s
          .addTextDisplayComponents((t) =>
            t.setContent(`### ${client.config.emojis.ok}  ${strings.done}\n${strings.commands.link.success(user)}`),
          )
          .setThumbnailAccessory((t) => t.setURL(user.avatar_url)),
      );
    return InteractionHelper.addSignatureToContainer(container);
  }

  /**
   * Returns the ranking status emoji of the beatmap.
   * @param status See {@link RankedStatus}
   */
  static getRankStatusEmoji(status: RankedStatus): string {
    switch (status) {
      case -2:
      case -1:
      case 0:
        return client.config.emojis.status.graveyard;
      case 1:
        return client.config.emojis.status.ranked;
      case 2:
      case 3:
        return client.config.emojis.status.qualified;
      default:
        return client.config.emojis.status.loved;
    }
  }

  static getScoreRankEmoji(rank: 'XH' | 'X' | 'SH' | 'S' | 'A' | 'B' | 'C' | 'D') {
    return client.config.emojis.rank[rank];
  }

  /**
   * Extracts the beatmap ID from various osu! URL formats.
   * @param input The osu! beatmap URL or ID.
   */
  static getBeatmapId(input: string): number | null {
    const trimmed = input.trim();

    // input is ID itself
    if (/^\d+$/.test(trimmed)) {
      return parseInt(trimmed);
    }

    try {
      const url = new URL(input);
      const path = url.pathname;
      const hash = url.hash;

      // #osu/2668755
      if (hash) {
        const match = hash.match(/\/(\d+)$/);
        if (match) {
          return parseInt(match[1]);
        }
      }

      // /b/2668755
      if (path.startsWith('/b/')) {
        const segments = path.split('/');
        const id = segments[2];
        if (id && /^\d+$/.test(id)) {
          return parseInt(id);
        }
      }

      // /beatmapsets/osu/2668755
      const match = path.match(/\/(\d+)$/);
      if (match) {
        return parseInt(match[1]);
      }

      return null;
    } catch (error) {
      return null;
    }
  }

  /**
   * Requests the .osu file from a beatmap and returns a `Beatmap` instance.
   * @param input A `DroidScore`, the ID or the MD5 hash of a beatmap.
   */
  static async getBeatmap(
    input: AnyDroidScore | ChatInputCommandInteraction | string | number,
  ): Promise<MapInfo<true> | null> {
    let hash;
    let hashOrID: string | number = '';
    if (input instanceof ChatInputCommandInteraction) {
      const strings = LocalizationHelper.getLocaleStrings(input.locale);
      let beatmapIDURL = input.options.getString('beatmap');
      if (!beatmapIDURL) {
        const cached_idOrHash = CacheManager.getChannelBeatmap(input.channel!);
        if (!cached_idOrHash) throw new AmeError(strings.commands.compare.no_cache);
        hashOrID = cached_idOrHash;
      } else {
        const id = DroidHelper.getBeatmapId(beatmapIDURL);
        if (!id) throw new AmeError(strings.commands.compare.no_map);
        hashOrID = id;
      }
    }

    const isDroidScore = input instanceof DroidScore || input instanceof DroidRXScore;

    if (isDroidScore) {
      hash = (input as AnyDroidScore).hash;
      hashOrID = hash;
    }

    if (!hashOrID) {
      if (typeof input == 'string') {
        hashOrID = DroidHelper.getBeatmapId(input) ?? input;
      } else if (typeof input == 'number') {
        hashOrID = input;
      } else {
        return null;
      }
    }

    const request = new OsuAPIRequestBuilder()
      .setEndpoint('get_beatmaps')
      .addParameter(typeof hashOrID === 'string' ? 'h' : 'b', hashOrID);
    const result = await request.sendRequest();
    if (result.statusCode !== 200) {
      throw new Error(`osu! API error: ${result.describeFailure()}`);
    }
    const mapinfo = JSON.parse(result.data.toString('utf-8')).at(0) as OsuAPIResponse;
    if (!mapinfo) {
      return null;
    }
    if (parseInt(mapinfo.mode) !== 0) {
      return null;
    }
    hash = mapinfo.file_md5;

    const db_beatmap = DatabaseManager.getBeatmap(isDroidScore ? input.hash : mapinfo.beatmap_id);
    if (db_beatmap) {
      const decoded_beatmap = new BeatmapDecoder().decode(db_beatmap, Modes.Osu).result;
      const map_info = MapInfo.from(mapinfo, decoded_beatmap);
      if (isDroidScore) {
        input.map_info = map_info;
        input.beatmap = decoded_beatmap;
      }
      return map_info;
    }

    if (client.config.debug)
      consola.debug({
        tag: 'DEBUG',
        message: `had to get beatmap ${mapinfo.beatmap_id} from osu.ppy.sh/osu/`,
      });
    let beatmap_file;
    const url = `https://osu.ppy.sh/osu/${mapinfo.beatmap_id.toString()}`;
    try {
      const data = await fetch(url);
      const text = await data.text();
      if (data.status >= 500) throw new Error(text);
      beatmap_file = text;
    } catch (e) {
      consola.error({
        message: `Requesting beatmap ${hash} failed, aborting`,
      });
      return null;
    }
    if (!beatmap_file) return null;

    const decoded_beatmap = new BeatmapDecoder().decode(beatmap_file).result;
    const fullmap = MapInfo.from(mapinfo, decoded_beatmap);
    if (isDroidScore) {
      input.map_info = fullmap;
      input.beatmap = decoded_beatmap;
    }

    DatabaseManager.storeBeatmap(hash, decoded_beatmap.metadata.beatmapId!, beatmap_file);
    return fullmap;
  }

  /**
   * Returns the ID of a beatmap from a URL present in the message.
   * @param message The `Message` to analyze.
   */
  static getBeatmapIDFromMessage(message: Message): number | null {
    const candidates = [message.content];
    const containers = message.components.filter((c) => c.data.type == ComponentType.Container);
    if (message.reference && message.messageSnapshots.size > 0) {
      const forwarded_msg = message.messageSnapshots.first();
      return this.getBeatmapIDFromMessage(forwarded_msg as any);
    }
    if (containers.length > 0) {
      const container = containers[0].toJSON() as APIContainerComponent;
      const text = JSON.stringify(container.components);
      candidates.push(text);
    } else if (message.embeds.length > 0) {
      const embed = message.embeds[0];
      candidates.push(embed.author ? embed.author.url || '' : '');
      candidates.push(embed.url || '');
    }
    if (candidates.length == 0) return null;
    let id: number | null = null;
    let i = 0;
    for (const entry of candidates) {
      const match = entry.match(/https?:\/\/(?:www\.)?osu\.ppy\.sh\/[^\s)]+/g);
      if (!match) continue;
      id = DroidHelper.getBeatmapId(match[0]);
      if (id) break;
      i++;
    }
    return id;
  }

  /**
   * Returns a beatmap from a URL present in the message.
   * @param message The `Message` to analyze.
   */
  static async getBeatmapFromMessage(message: Message): Promise<MapInfo<true> | null> {
    const id = this.getBeatmapIDFromMessage(message);
    if (id) return this.getBeatmap(id);
    return null;
  }

  /**
   * Gets a user's best score in a beatmap.
   * @param user The `DroidUser` to get the score from.
   * @param map The beatmap to get the score in.
   * @param order Whether to order the scores by `pp` or `score`. Defaults to `pp`.
   * @param server The osu!droid server to compare the scores in.
   */
  static async compare(
    user: AnyDroidUser,
    map: MapInfo<true>,
    order: 'score' | 'pp' = 'pp',
    server?: DroidServerName,
  ): Promise<AnyDroidScore | null> {
    const resolved_server = server ?? getUserServer(user);
    const lb_order = order == 'pp' ? (map.approved == 1 ? 'pp' : 'score') : 'score';

    const scores = await user.getScores({ beatmapOrHash: map, order: lb_order });
    const score = scores[0];
    if (!score) return null;

    let leaderboard_score: AnyDroidScore | undefined;

    if (resolved_server == 'rx') {
      const leaderboard = await DroidRXServer.getMapLeaderboard(map);
      leaderboard_score =
        leaderboard.find((entry) => entry.id == score.id) ?? leaderboard.find((entry) => entry.uid == user.id);
    } else {
      const { personal_best, leaderboard } = await DroidServer.getMapLeaderboard({
        beatmapOrHash: map,
        user: user.id,
        order: lb_order,
      });
      leaderboard_score = personal_best ?? leaderboard.find((entry) => entry.id == score.id);
    }

    if (leaderboard_score) score.mods = leaderboard_score.mods;

    return score;
  }

  /**
   * Resolves the osu!droid user of a Discord user or interaction.
   * @param input The Discord user or interaction.
   * @param server The osu!droid server to resolve the user in.
   */
  static resolveUser(input: User | CommandInteraction, server?: DroidServerName): string | number {
    const strings = LocalizationHelper.getLocaleStrings(input instanceof CommandInteraction ? input.locale : 'en-US');
    if (input instanceof User) {
      const resolved_server = server ?? this.resolveServer(input);
      const db_user = DatabaseManager.getUserLink(input, resolved_server);
      if (!db_user) throw new AmeError(strings.mention_no_link);
      return db_user.uid;
    } else {
      if (input instanceof ChatInputCommandInteraction) {
        const mention_user = input.options.getUser('user');
        if (mention_user) return this.resolveUser(mention_user, server);

        const username = input.options.getString('username');
        const uid = input.options.getInteger('uid');
        if (username || uid) return (uid ?? username)!;
      }
      return this.resolveUser(input.user, server);
    }
  }

  static getModsString(mods: ModMap) {
    const mod_str = mods.toString();
    const mod_list = mod_str.split(',');
    let string = '';
    for (const mod of mod_list) {
      if (mod.startsWith('CS')) {
        const rate = mod
          .match(/\b(\d+(?:\.\d+)?)(?=x\b)/)![1]
          .replace('.', '') as keyof typeof client.config.emojis.mods.CS;
        string += `${client.config.emojis.mods.CS[rate]} `;
      } else string += `${client.config.emojis.mods[mod as keyof typeof client.config.emojis.mods]} `;
    }
    return string;
  }
}
