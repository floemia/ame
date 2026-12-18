import { client } from '@base';
import {
  AnyDroidUser,
  BeatmapDBEntry,
  DroidLinkData,
  DroidServerName,
  getUserServer,
  ServerConfig,
  ServerDBEntry,
  TrackingConfig,
  TrackingUser,
  TrackingUserDBEntry,
} from '@structures/database';
import Database from 'better-sqlite3';
import { Guild, TextChannel, User } from 'discord.js';
import consola from 'consola';
import path from 'path';

const root = path.join(__dirname, '../../..');

/**
 * Manages the database that contains links between Discord accounts and osu!droid profiles.
 */
export abstract class DatabaseManager {
  /**
   * The path to the database file.
   */
  private static readonly db_path: string = path.join(root, './ame.db');

  /**
   * The database containing every table used by the bot.
   */
  private static db: Database.Database | undefined;

  /**
   * Returns the database, creating it and its tables if they don't exist.
   */
  private static getDatabase(): Database.Database {
    if (this.db) return this.db;
    const database = new Database(this.db_path);
    database.exec(
      'CREATE TABLE IF NOT EXISTS linked_users (' +
        'discord_id TEXT PRIMARY KEY NOT NULL,' +
        'uid INTEGER NOT NULL,' +
        'linked_date INTEGER NOT NULL);' +
        'CREATE TABLE IF NOT EXISTS linked_users_rx (' +
        'discord_id TEXT PRIMARY KEY NOT NULL,' +
        'uid INTEGER NOT NULL,' +
        'linked_date INTEGER NOT NULL);' +
        "CREATE TABLE IF NOT EXISTS default_server (" +
        'discord_id TEXT PRIMARY KEY NOT NULL,' +
        "server TEXT NOT NULL DEFAULT 'main');" +
        'CREATE TABLE IF NOT EXISTS beatmaps (' +
        'id INTEGER UNIQUE,' +
        'hash TEXT PRIMARY KEY,' +
        'data TEXT NOT NULL);' +
        'CREATE TABLE IF NOT EXISTS tracking_users (' +
        'uid INTEGER PRIMARY KEY NOT NULL,' +
        "server TEXT NOT NULL DEFAULT 'main'," +
        'servers TEXT NOT NULL,' +
        'last_score_date INTEGER NOT NULL);' +
        'CREATE TABLE IF NOT EXISTS server_configs (' +
        'guild_id TEXT PRIMARY KEY NOT NULL,' +
        "prefix TEXT NOT NULL DEFAULT '='," +
        'tracking TEXT NOT NULL)',
    );
    const server_config_columns = database.prepare('PRAGMA table_info(server_configs)').all() as { name: string }[];
    if (!server_config_columns.some((column) => column.name === 'prefix'))
      database.exec("ALTER TABLE server_configs ADD COLUMN prefix TEXT NOT NULL DEFAULT '='");
    const tracking_columns = database.prepare('PRAGMA table_info(tracking_users)').all() as { name: string }[];
    if (!tracking_columns.some((column) => column.name === 'server'))
      database.exec("ALTER TABLE tracking_users ADD COLUMN server TEXT NOT NULL DEFAULT 'main'");
    this.db = database;
    return database;
  }

  /**
   * Returns the name of the table that stores the links of a server.
   * @param server The osu!droid server.
   */
  private static getLinkTable(server: DroidServerName): string {
    return server == 'rx' ? 'linked_users_rx' : 'linked_users';
  }

  /**
   * Stores a link between a Discord user and an osu!droid profile.
   *
   * If the Discord user is already linked, the existing link is overwritten.
   * @param user The Discord user.
   * @param droidUser The osu!droid user to link the Discord user to.
   * @param server The osu!droid server the user belongs to.
   */
  static linkDroidUser(user: User, droidUser: AnyDroidUser, server?: DroidServerName): void {
    const resolved_server = server ?? getUserServer(droidUser);
    this.getDatabase()
      .prepare(
        `INSERT INTO ${this.getLinkTable(resolved_server)} (discord_id, uid, linked_date) VALUES (?, ?, ?) ` +
          'ON CONFLICT(discord_id) DO UPDATE SET uid = excluded.uid, linked_date = excluded.linked_date',
      )
      .run(user.id, droidUser.id, Date.now());
    if (client.config.debug)
      consola.debug({
        tag: 'DEBUG',
        message: `linked user ${droidUser.username} - ${droidUser.id} to ${user.id} - ${user.username} in the ${resolved_server} server, saved in link database`,
      });
  }

  /**
   * Retrieves the link data of a Discord user. `undefined` if unlinked.
   * @param user The Discord user.
   * @param server The osu!droid server to get the link from.
   */
  static getUserLink(user: User, server?: DroidServerName): DroidLinkData | undefined {
    const droidUser = this.getDatabase()
      .prepare(`SELECT discord_id, uid, linked_date FROM ${this.getLinkTable(server ?? 'main')} WHERE discord_id = ?`)
      .get(user.id) as DroidLinkData | undefined;

    if (droidUser) {
      if (client.config.debug)
        consola.debug({
          tag: 'DEBUG',
          message: `got linked user ${droidUser.uid} to ${user.id} - ${user.username} from link database`,
        });
    } else {
      if (client.config.debug)
        consola.debug({
          tag: 'DEBUG',
          message: `${user.id} - ${user.username}, not in link database`,
        });
    }

    return droidUser;
  }

  /**
   * Retrieves the default osu!droid server of a Discord user. `main` if not set.
   * @param user The Discord user.
   */
  static getUserDefaultServer(user: User): DroidServerName {
    const entry = this.getDatabase()
      .prepare('SELECT server FROM default_server WHERE discord_id = ?')
      .get(user.id) as { server: string } | undefined;
    return entry?.server == 'rx' ? 'rx' : 'main';
  }

  /**
   * Stores the default osu!droid server of a Discord user.
   * @param user The Discord user.
   * @param server The server to set as the user's default.
   */
  static setUserDefaultServer(user: User, server: DroidServerName): void {
    this.getDatabase()
      .prepare(
        'INSERT INTO default_server (discord_id, server) VALUES (?, ?) ' +
          'ON CONFLICT(discord_id) DO UPDATE SET server = excluded.server',
      )
      .run(user.id, server);
    if (client.config.debug)
      consola.debug({
        tag: 'DEBUG',
        message: `set ${user.id} - ${user.username}'s default server to ${server}`,
      });
  }

  /**
   * Retrieves the content of a stored .osu beatmap file.
   * @param hashOrID The ID or the MD5 hash of the beatmap.
   */
  static getBeatmap(hash: string): string | undefined {
    const entry = this.getDatabase().prepare('SELECT data FROM beatmaps WHERE hash = ?').get(hash) as BeatmapDBEntry;
    if (!entry) return;
    if (client.config.debug) consola.debug({ tag: 'DEBUG', message: `got beatmap ${hash} from the database` });
    return entry.data;
  }

  /**
   * Stores a beatmap into the database.
   * @param hash MD5 hash of the beatmap.
   * @param id ID of the beatmap.
   * @param osu_file The contents of the .osu file.
   */
  static storeBeatmap(hash: string, id: number, osu_file: string): void {
    this.getDatabase()
      .prepare(
        `
  INSERT INTO beatmaps (id, hash, data)
  VALUES (@id, @hash, @data)
  ON CONFLICT(hash) DO UPDATE SET
    id = COALESCE(excluded.id, beatmaps.id),
    data = excluded.data`,
      )
      .run({ id, hash, data: osu_file });
    if (client.config.debug) consola.debug({ tag: 'DEBUG', message: `stored beatmap ${id} - ${hash} in the database` });
  }

  /**
   * Adds a user to the score tracking system in a specific server.
   * @param user The `DroidUser` to track.
   * @param guild The guild to track this user in.
   * @param server The osu!droid server the user belongs to.
   */
  static storeTrackingUser(user: AnyDroidUser, guild: Guild, server?: DroidServerName): void {
    const resolved_server = server ?? getUserServer(user);
    const last_score_date = user.scores.recent[0]?.played_at?.getTime() ?? Date.now();
    const inDB = this.getTrackingUser(user);

    if (!inDB) {
      this.getDatabase()
        .prepare('INSERT INTO tracking_users (uid, server, servers, last_score_date) VALUES (?, ?, ?, ?)')
        .run(user.id, resolved_server, JSON.stringify([guild.id]), last_score_date);

      if (client.config.debug)
        consola.debug({
          tag: 'DEBUG',
          message: `stored ${resolved_server} user ${user.username} - ${user.id} - guild ${guild.id} in the score tracking database`,
        });
    } else if (!inDB.servers.includes(guild.id) || inDB.server != resolved_server) {
      if (!inDB.servers.includes(guild.id)) inDB.servers.push(guild.id);
      this.getDatabase()
        .prepare('UPDATE tracking_users SET server = ?, servers = ? WHERE uid = ?')
        .run(resolved_server, JSON.stringify(inDB.servers), user.id);

      if (client.config.debug)
        consola.debug({
          tag: 'DEBUG',
          message: `added ${resolved_server} user ${user.username} - ${user.id} to new guild ${guild.id} in the score tracking database`,
        });
    }
  }

  /**
   * Retrieves a tracked user by their osu!droid user ID. `undefined` if not tracked.
   * @param user The osu!droid user.
   */
  static getTrackingUser(user: AnyDroidUser): TrackingUser | undefined {
    const entry = this.getDatabase()
      .prepare('SELECT uid, server, servers, last_score_date FROM tracking_users WHERE uid = ?')
      .get(user.id) as TrackingUserDBEntry | undefined;
    if (!entry) return;
    return this.mapTrackingEntry(entry);
  }

  /**
   * Returns an entry of the tracking database as a usable format.
   * @param entry An entry of the user tracking database.
   */
  static mapTrackingEntry(entry: TrackingUserDBEntry): TrackingUser {
    let servers: string[] = [];
    servers = JSON.parse(entry.servers);
    return {
      uid: entry.uid,
      server: entry.server == 'rx' ? 'rx' : 'main',
      servers,
      last_score_date: entry.last_score_date,
    };
  }

  /**
   * Retrieves every user in the score tracking system.
   */
  static getTrackingUsers(): TrackingUser[] {
    const entries = this.getDatabase()
      .prepare('SELECT uid, server, servers, last_score_date FROM tracking_users')
      .all() as TrackingUserDBEntry[];
    return entries.map((entry) => this.mapTrackingEntry(entry));
  }

  /**
   * Updates the date of the latest processed score of a tracked user.
   * @param user The osu!droid user.
   */
  static updateTrackingUser(user: AnyDroidUser): void {
    const time = user.scores.recent[0]?.played_at?.getTime() ?? Date.now();
    this.getDatabase().prepare('UPDATE tracking_users SET last_score_date = ? WHERE uid = ?').run(time, user.id);
    if (client.config.debug)
      consola.debug({
        tag: 'DEBUG',
        message: `entry ${user.id} - ${user.username} was updated with timestamp ${time} in the score tracking database`,
      });
  }

  /**
   * Removes a user from the score tracking system in a specific guild.
   * @param user The tracked `DroidUser`.
   * @param guild The server where this user is tracked in.
   */
  static removeTrackingUser(user: AnyDroidUser, guild: Guild): void {
    const inDB = this.getTrackingUser(user);
    const db = this.getDatabase();
    if (!inDB) return;

    if (inDB.servers.length == 1) {
      db.prepare('DELETE FROM tracking_users WHERE uid = ?').run(user.id);
      if (client.config.debug)
        consola.debug({
          tag: 'DEBUG',
          message: `removed ${user.username} - ${user.id} from the score tracking database`,
        });
      return;
    }

    const new_servers = inDB.servers.filter((s) => s != guild.id);
    db.prepare('UPDATE tracking_users SET servers = ? WHERE uid = ?').run(JSON.stringify(new_servers), user.id);
    if (client.config.debug)
      consola.debug({
        tag: 'DEBUG',
        message: `removed ${user.username} - ${user.id} from guild ${guild.id} in the score tracking database`,
      });
  }

  /**
   * Stores the tracking channel ID of a server.
   * @param guild The Discord server.
   * @param channel The `TextChannel` where scores will be sent in.
   */
  static setGuildTrackingChannel(guild: Guild, channel: TextChannel): void {
    const settings = this.initGuildConfig(guild);
    settings.tracking.channel_id = channel.id;
    this.getDatabase()
      .prepare(
        'INSERT INTO server_configs (guild_id, tracking) VALUES (?, ?) ' +
          'ON CONFLICT(guild_id) DO UPDATE SET tracking = excluded.tracking',
      )
      .run(guild.id, JSON.stringify(settings.tracking));
  }

  /**
   * Stores the score tracking system status of a server.
   * @param guild The Discord server.
   * @param enabled The status of the system.
   */
  static setGuildTrackingStatus(guild: Guild, enabled: boolean): void {
    const settings = this.initGuildConfig(guild);
    settings.tracking.enabled = enabled;
    this.getDatabase()
      .prepare(
        'INSERT INTO server_configs (guild_id, tracking) VALUES (?, ?) ' +
          'ON CONFLICT(guild_id) DO UPDATE SET tracking = excluded.tracking',
      )
      .run(guild.id, JSON.stringify(settings.tracking));
  }

  /**
   * Stores the message command prefix of a server.
   * @param guild The Discord server.
   * @param prefix The prefix to set.
   */
  static setGuildPrefix(guild: Guild, prefix: string): void {
    const settings = this.initGuildConfig(guild);
    settings.prefix = prefix;
    this.getDatabase()
      .prepare(
        'INSERT INTO server_configs (guild_id, prefix, tracking) VALUES (?, ?, ?) ' +
          'ON CONFLICT(guild_id) DO UPDATE SET prefix = excluded.prefix',
      )
      .run(guild.id, prefix, JSON.stringify(settings.tracking));
  }

  /**
   * Retrieves a Discord server's configuration. `undefined` if not configured.
   * @param guild The Discord server or its ID.
   */
  static getGuildConfig(guild: Guild): ServerConfig {
    const settings = this.getDatabase()
      .prepare('SELECT guild_id, prefix, tracking FROM server_configs WHERE guild_id = ?')
      .get(guild.id) as ServerDBEntry | undefined;
    if (!settings) return this.createConfig(guild);
    const tracking_config = JSON.parse(settings.tracking) as TrackingConfig;
    return {
      guild_id: settings.guild_id,
      prefix: settings.prefix,
      tracking: tracking_config,
    };
  }

  /**
   * Creates and returns an entry in the server configuration database.
   * @param guild The server to create the config of.
   */
  static initGuildConfig(guild: Guild): ServerConfig {
    const inDB = this.getGuildConfig(guild);
    if (inDB) return inDB;
    this.createConfig(guild);
    return this.getGuildConfig(guild)!;
  }

  /**
   * Creates a new entry in the database for the config of a guild.
   * @param guild The `Guild` to create the config for.
   * @returns
   */
  private static createConfig(guild: Guild): ServerConfig {
    const default_tracking: TrackingConfig = {
      channel_id: '',
      enabled: true,
    };
    this.getDatabase()
      .prepare('INSERT INTO server_configs (guild_id, prefix, tracking) VALUES (?, ?, ?)')
      .run(guild.id, '=', JSON.stringify(default_tracking));
    if (client.config.debug)
      consola.debug({
        tag: 'DEBUG',
        message: `added config for ${guild.id} in the server config database`,
      });
    return this.getGuildConfig(guild);
  }
  /**
   * Retrieves every Discord server configuration.
   */
  static getGuildConfigs(): ServerConfig[] {
    return this.getDatabase().prepare('SELECT guild_id, prefix, tracking FROM server_configs').all() as ServerConfig[];
  }
}
