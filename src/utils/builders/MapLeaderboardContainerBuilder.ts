import { client } from '@base';
import { DroidRXScore } from '@floemia/osu-droid-rx-tools';
import { ResponseStrings } from '@localization/index';
import { MapInfo } from '@rian8337/osu-base';
import {
  DroidDifficultyCalculator,
  DroidPerformanceCalculator,
  OsuDifficultyCalculator,
  OsuPerformanceCalculator,
} from '@rian8337/osu-difficulty-calculator';
import { AnyDroidScore, DroidServerName } from '@structures/database';
import { ColorHelper, DroidHelper, InteractionHelper, TimeHelper, URLHelper } from '@utils/helpers';
import { APIContainerComponent, ActionRowBuilder, ButtonBuilder, ButtonStyle, ContainerBuilder } from 'discord.js';

/**
 * Builds containers that display a beatmap's leaderboard.
 */
export class MapLeaderboardContainerBuilder extends ContainerBuilder {
  private scores_per_page = 5;
  private scores: AnyDroidScore[] = [];
  private type: 'pp' | 'score' = 'score';
  private strings = new ResponseStrings();
  private server: DroidServerName = 'main';
  private beatmap: MapInfo<true> | null = null;

  constructor(data?: APIContainerComponent) {
    super(data);
  }

  /**
   * Sets the beatmap to display information for.
   * @param beatmap The beatmap to display.
   */
  setBeatmap(beatmap: MapInfo<true>): MapLeaderboardContainerBuilder {
    this.beatmap = beatmap;
    return this;
  }

  /**
   * Adds the beatmap information and action buttons to a container.
   * @param container The container to add the header to.
   */
  private addBeatmapHeader(container: MapLeaderboardContainerBuilder): void {
    const beatmap = this.beatmap;
    if (!beatmap) return;

    const status = DroidHelper.getRankStatusEmoji(beatmap.approved);
    let star_rating = '';
    let max_pp = '';
    try {
      const osu_diff = new OsuDifficultyCalculator().calculate(beatmap.beatmap);
      star_rating = `${osu_diff.starRating.toLocaleString('en-US', { maximumFractionDigits: 2 })} ⭐`;
      const osu_pp = new OsuPerformanceCalculator(osu_diff).calculate().total;
      max_pp = `${osu_pp.toLocaleString('en-US', { maximumFractionDigits: 2 })}pp`;

      try {
        const droid_diff = new DroidDifficultyCalculator().calculate(beatmap.beatmap);
        const droid_pp = new DroidPerformanceCalculator(droid_diff).calculate().total;
        max_pp = `${droid_pp.toLocaleString('en-US', { maximumFractionDigits: 2 })}dpp` + `・${max_pp}`;
      } catch {}
    } catch {}
    const title = `### **${status} ${URLHelper.createHyperlink(`${beatmap.artist} - ${beatmap.title} [${beatmap.version}]`, beatmap.beatmapLink)}**`;
    const { AR, OD, CS, HP, BPM, length } = client.config.emojis.attributes;
    const { circle, slider, spinner } = client.config.emojis;
    const map_length = TimeHelper.secondsToMMSS(beatmap.totalLength);
    const bpm = beatmap.bpm.toLocaleString('en-US', { maximumFractionDigits: 2 });
    const { ar, od, cs, hp } = beatmap.beatmap?.difficulty!;
    const max_combo = (beatmap.maxCombo ?? beatmap.beatmap.maxCombo).toLocaleString('en-US');
    const max_combo_str = `${star_rating}・${max_pp}・${max_combo}x`;

    container.setAccentColor(ColorHelper.hexToNumber(client.config.colors.ok)).addSectionComponents((s) =>
      s
        .addTextDisplayComponents((t) => t.setContent(`${title}\n**${max_combo_str}**`))
        .addTextDisplayComponents((t) =>
          t.setContent(
            `**${length} ${map_length}  ${BPM} ${bpm}  ${circle} ${beatmap.circles.toLocaleString('en-US')}  ${slider} ${beatmap.sliders.toLocaleString('en-US')}  ${spinner} ${beatmap.spinners.toLocaleString('en-US')}**`,
          ),
        )
        .addTextDisplayComponents((t) =>
          t.setContent(
            `**${AR} ${ar.toLocaleString('en-US', { maximumFractionDigits: 2 })}  ${OD} ${od.toLocaleString('en-US', { maximumFractionDigits: 2 })}  ${HP} ${hp.toLocaleString('en-US', { maximumFractionDigits: 2 })}  ${CS} ${cs.toLocaleString('en-US', { maximumFractionDigits: 2 })}**`,
          ),
        )
        .setThumbnailAccessory((t) => t.setURL(URLHelper.getBeatmapCover(beatmap.beatmapSetId, 'list'))),
    );
    container.addActionRowComponents(
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
          .setStyle(ButtonStyle.Link)
          .setLabel(this.strings.commands.leaderboard.download)
          .setURL(`https://beatconnect.io/b/${beatmap.beatmapSetId}`),
        new ButtonBuilder()
          .setStyle(ButtonStyle.Link)
          .setLabel(this.strings.commands.leaderboard.preview)
          .setURL(`https://kiki-bm.app/?s=${beatmap.beatmapSetId}&b=${beatmap.beatmapId}`),
      ),
    );
    container.addSeparatorComponents((s) => s);
  }

  /**
   * Sets the scores of the leaderboard.
   * @param scores The scores to display.
   */
  setScores(scores: AnyDroidScore[]): MapLeaderboardContainerBuilder {
    this.scores = scores;
    if (scores[0] instanceof DroidRXScore) this.server = 'rx';
    return this;
  }

  setType(type: 'pp' | 'score'): MapLeaderboardContainerBuilder {
    this.type = type;
    return this;
  }
  setLanguage(strings: ResponseStrings): MapLeaderboardContainerBuilder {
    this.strings = strings;
    return this;
  }

  /**
   * The total amount of pages.
   */
  get pages(): number {
    return Math.max(1, Math.ceil(this.scores.length / this.scores_per_page));
  }

  private getScorePage(page: number): AnyDroidScore[] {
    const start = page * this.scores_per_page;
    return this.scores.slice(start, start + this.scores_per_page);
  }

  /**
   * Builds a container showing the scores of the given page.
   * @param page The page index, starting at 0.
   */
  setPage(page: number = 0): MapLeaderboardContainerBuilder {
    page = Math.min(Math.max(Math.trunc(page), 0), this.pages - 1);
    const scores = this.getScorePage(page);
    const container = new MapLeaderboardContainerBuilder(this.toJSON());
    this.addBeatmapHeader(container);
    if (scores.length == 0) {
      container.addTextDisplayComponents((t) => t.setContent(this.strings.commands.leaderboard.empty));
    }
    const lb_type = '-# ' + this.strings.commands.leaderboard.beatmap(this.type, this.server);
    container.addTextDisplayComponents((t) => t.setContent(lb_type));

    for (const [i, score] of scores.entries()) {
      const number = page * this.scores_per_page + i + 1;
      const rank = DroidHelper.getScoreRankEmoji(score.rank);
      const pp =
        score.pp == null
          ? ''
          : `${score.pp.toLocaleString('en-US', { maximumFractionDigits: 2 })}${this.server == 'rx' ? 'pp' : 'dpp'}`;
      const acc =
        (score.accuracy.value * 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) +
        '%';
      const combo = `${score.max_combo.toLocaleString('en-US')}x`;
      const total_score = score.total_score.toLocaleString('en-US');

      const primary = this.type == 'pp' ? pp : total_score;
      const secondary = this.type == 'pp' ? total_score : pp;
      const values = [primary ? `**${primary}**` : '', secondary].filter(Boolean).join('  ');

      const stats = `${rank}・${values}  ${acc}  ${combo}`;

      container.addTextDisplayComponents((t) =>
        t.setContent(
          `**#${number}・${URLHelper.createHyperlink(score.username, `https://osudroid.moe/profile.php?uid=${score.uid}`)}**  ${score.mods.size > 0 ? `+${score.mods.toString()}` : ''}\n${stats}`,
        ),
      );
    }

    InteractionHelper.addSignatureToContainer(container);
    return container;
  }
}
