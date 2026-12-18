import { AttachmentBuilder, ContainerBuilder } from 'discord.js';
import { ColorHelper, InteractionHelper } from '@utils/helpers';
import { CacheManager } from '@utils/managers';
import { DroidCard } from '@floemia/osu-droid-card';
import { AnyDroidUser, DroidServerName, getUserServer } from '@structures/database';

/**
 * Builds osu!droid profile containers.
 */
export class ProfileContainerBuilder extends ContainerBuilder {
  private user: AnyDroidUser;
  private server: DroidServerName;
  file: AttachmentBuilder | undefined;
  constructor(user: AnyDroidUser, server?: DroidServerName) {
    super();
    this.user = user;
    this.server = server ?? getUserServer(user);
  }

  async createCard() {
    let buffer = CacheManager.getProfileCard(this.user, this.server);
    if (!buffer) {
      buffer = Buffer.from(await DroidCard.create(this.user, { server: this.server }));
      CacheManager.storeProfileCard(this.user, buffer, this.server);
    }
    const color = await ColorHelper.getAccentColor(buffer);
    this.file = new AttachmentBuilder(buffer, { name: `${this.user.id}.png` });
    this.setAccentColor(color).addMediaGalleryComponents((m) =>
      m.addItems((i) => i.setURL(`attachment://${this.user.id}.png`)),
    );
    InteractionHelper.addSignatureToContainer(this);
    return this;
  }
}
