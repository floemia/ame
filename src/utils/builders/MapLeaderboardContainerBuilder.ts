import { client } from '@base';
import { DroidRXScore } from '@floemia/osu-droid-rx-tools';
import { ResponseStrings } from '@localization/index';
import { MapInfo } from '@rian8337/osu-base';
import { AnyDroidScore, DroidServerName } from '@structures/database';
import { DroidHelper, InteractionHelper, TimeHelper, URLHelper } from '@utils/helpers';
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

  constructor(data?: APIContainerComponent) {
    super(data);
  }

  /**
   * Sets the title of the leaderboard.
   * @param title The title to display at the top of the container.
   */
  setBeatmap(beatmap: MapInfo): MapLeaderboardContainerBuilder {
    const status = DroidHelper.getRankStatusEmoji(beatmap.approved);
    const title = `**${status}  ${URLHelper.createHyperlink(`${beatmap.artist} - ${beatmap.title} [${beatmap.version}]`, beatmap.beatmapLink)}**`;
    console.log(`${beatmap.artist} - ${beatmap.title} [${beatmap.version}]`);
    const { AR, OD, CS, HP, BPM, length } = client.config.emojis.attributes;
    const { circle, slider, spinner } = client.config.emojis;
    const map_length = TimeHelper.secondsToMMSS(beatmap.totalLength);
    const bpm = beatmap.bpm.toLocaleString('en-US', { maximumFractionDigits: 2 });
    const { ar, od, cs, hp } = beatmap.beatmap?.difficulty!;
    this.addSectionComponents((s) =>
      s
        .addTextDisplayComponents((t) =>
          t.setContent(
            `## ${title}\n**${AR} ${ar.toLocaleString('en-US', { maximumFractionDigits: 2 })}  ${OD} ${od.toLocaleString('en-US', { maximumFractionDigits: 2 })}  ${HP} ${hp.toLocaleString('en-US', { maximumFractionDigits: 2 })}  ${CS} ${cs.toLocaleString('en-US', { maximumFractionDigits: 2 })}**\n**${length} ${map_length}  ${BPM} ${bpm}  ${circle} ${beatmap.circles}  ${slider} ${beatmap.sliders}  ${spinner} ${beatmap.spinners}**`,
          ),
        )
        .setThumbnailAccessory((t) => t.setURL(URLHelper.getBeatmapCover(beatmap.beatmapSetId, 'list'))),
    );
    this.addActionRowComponents(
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
    this.addSeparatorComponents((s) => s);

    return this;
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
    container.addTextDisplayComponents((s) =>
      s.setContent('### ' + this.strings.commands.leaderboard.beatmap(this.type, this.server)),
    );
    if (scores.length == 0) {
      container.addTextDisplayComponents((t) => t.setContent(this.strings.commands.leaderboard.empty));
    }
    for (const [i, score] of scores.entries()) {
      const number = page * this.scores_per_page + i + 1;
      const rank = DroidHelper.getScoreRankEmoji(score.rank);
      const pp = score.pp == null ? '' : `${score.pp.toLocaleString('en-US', { maximumFractionDigits: 2 })}pp`;
      const acc =
        (score.accuracy.value * 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) +
        '%';
      const combo = `${score.max_combo.toLocaleString('en-US')}x`;
      const total_score = score.total_score.toLocaleString('en-US');

      const stats = `${rank}・${pp}  ${acc}  ${combo}  ${total_score}`;

      container.addTextDisplayComponents((t) =>
        t.setContent(
          `**#${number}・${score.username}**  ${score.mods.size > 0 ? `+${score.mods.toString()}` : ''}\n${stats}`,
        ),
      );
    }

    InteractionHelper.addSignatureToContainer(container);
    return container;
  }
}
