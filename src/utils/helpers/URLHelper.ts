/**
 * The supported types of beatmap cover images.
 */
export type BeatmapCoverType =
  'cover' | 'cover@2x' | 'card' | 'card@2x' | 'list' | 'list@2x' | 'slimcover' | 'slimcover@2x' | 'raw' | 'fullsize';

/**
 * Helps with URL related operations.
 */
export abstract class URLHelper {
  /**
   * Creates a markdown hyperlink, escaping closing brackets in the label.
   * @param label The text to display.
   * @param url The URL to link to.
   */
  static createHyperlink(label: string, url: string): string {
    let depth = 0;
    let safeLabel = '';

    for (const char of label) {
      if (char == '\\') {
        safeLabel += '\\\\';
      } else if (char == '[') {
        depth++;
        safeLabel += char;
      } else if (char == ']') {
        if (depth > 0) {
          depth--;
          safeLabel += char;
        } else {
          safeLabel += '\\]';
        }
      } else {
        safeLabel += char;
      }
    }

    return `[${safeLabel}](${url})`;
  }

  /**
   * Returns the URL of a beatmap's cover image.
   * @param beatmapSetId The ID of the beatmap set.
   * @param type The type of cover to get. Defaults to `cover`.
   */
  static getBeatmapCover(beatmapSetId: number | string | undefined, type: BeatmapCoverType = 'cover'): string {
    return `https://assets.ppy.sh/beatmaps/${beatmapSetId}/covers/${type}.jpg`;
  }
}
