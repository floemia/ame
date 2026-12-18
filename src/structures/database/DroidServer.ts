import { DroidRXScore, DroidRXUser } from '@floemia/osu-droid-rx-tools';
import { DroidScore, DroidUser } from '@floemia/osu-droid-tools';

/**
 * The osu!droid servers supported by the bot.
 */
export type DroidServerName = 'main' | 'rx';

/**
 * A user from any of the supported osu!droid servers.
 */
export type AnyDroidUser = DroidUser | DroidRXUser;

/**
 * A score from any of the supported osu!droid servers.
 */
export type AnyDroidScore = DroidScore | DroidRXScore;

/**
 * Returns the server a user belongs to.
 * @param user The osu!droid user.
 */
export function getUserServer(user: AnyDroidUser): DroidServerName {
  return user instanceof DroidRXUser ? 'rx' : 'main';
}

/**
 * Returns the server a score belongs to.
 * @param score The osu!droid score.
 */
export function getScoreServer(score: AnyDroidScore): DroidServerName {
  return score instanceof DroidRXScore ? 'rx' : 'main';
}

/**
 * Returns the full display name of an osu!droid server.
 * @param server The server to get the name of.
 */
export function getServerDisplayName(server: DroidServerName): string {
  return server == 'rx' ? 'osudroid!relax' : 'osu!droid';
}
