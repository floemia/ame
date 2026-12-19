import { client } from '@base';
import { getServerDisplayName, type AnyDroidUser, type DroidServerName } from '@structures/database';
import { ResponseStrings } from '@localization';
import { DroidHelper, EmojiHelper, URLHelper } from '@utils/helpers';
import { TextChannel } from 'discord.js';

export class SpanishStrings extends ResponseStrings {
  done = 'listo!!';
  error = 'ocurrió un error... <@596481414426525696> mirá los logs ahora!!!';
  user_dne = 'ese usuario no existe!!';
  no_link = 'no tienes un perfil de osu!droid vinculado!!! usa `/link` primero💢💢';
  mapped_by = (mapper: string, id: number) =>
    `mapeado por ${URLHelper.createHyperlink(mapper, `https://osu.ppy.sh/users/${id}`)}`;
  mention_no_link = 'ese usuario no tiene un perfil de osu!droid vinculado... 🥺';
  cooldown(time_left: number) {
    const str = time_left.toFixed(2) + 's';
    return `basta!!! tienes un cooldown de ${str}!!!`;
  }
  no_params = `no me diste ningún parámetro!!!`;
  no_perms = `herman@ no tienes permiso para hacer eso smh💢💢💢💢`;
  no_scores = 'ese usuario no tiene ningún score... 🥺';
  command_disabled = `este comando está temporalmente deshabilitado...🥺`;

  commands = {
    ame: {
      tracking: {
        started: 'listo!! el sistema de tracking de scores se inició!',
        already_running: 'el sistema de tracking de scores está en ejecución!!💢💢',
        stopped: 'el sistema de tracking de scores se detuvo...🥺',
        updating: 'actualizando todas las entradas del sistema de tracking de scores... mira los logs',
        status: (running: boolean, users: number) =>
          `el sistema de tracking de scores está ${running ? 'en ejecución' : 'detenido'} con ${users} usuario(s).`,
      },
    },
    link: {
      success: (user: AnyDroidUser) => `tu discord se vinculó correctamente a  ${DroidHelper.userToString(user)}!!`,
    },
    server: {
      set: (server: DroidServerName) => `listo!! tu servidor de osu!droid predeterminado ahora es \`${server}\`!!`,
    },
    recent: {
      success: (user: AnyDroidUser, index?: number) =>
        `${EmojiHelper.getRandomAmeEmoji()} | score reciente${index ? ` #${index}` : ''} de **${user.username}**:`,
    },
    compare: {
      no_cache: 'no hay ningún beatmap siendo conversado en este canal!!!💢💢',
      no_map: 'no pude encontrar ese beatmap... 🥺',
      no_score: 'no tienes ningún score en ese beatmap!! smh💢',
      success: (user: AnyDroidUser) =>
        `${EmojiHelper.getRandomAmeEmoji()} | score de comparación de **${user.username}**:`,
    },
    error: `ocurrió un error al ejecutar este comando... <@:${client.config.developer}:> revisa la consola!!!!`,
    config: {
      prefix_set: (prefix: string) => `listo!! el prefijo de los comandos de mensaje ahora es \`${prefix}\`!!`,
    },
    tracking: {
      channel_set: (channel: TextChannel, has_perms: boolean) =>
        `listo!! el canal de tracking de scores ahora es ${channel}.${!has_perms ? ' **pero... no tengo permisos para enviar nada ahí!!1!1💢💢💢**' : ''}`,
      status_set: (status: boolean) => `listo!! ${status ? 'activé' : 'desactivé'} el sistema de tracking de scores!!`,
      user_add: (user: AnyDroidUser) => `añadí a  ${DroidHelper.userToString(user)}  al sistema de tracking de scores!`,
      user_delete: (user: AnyDroidUser) =>
        `quité a  ${DroidHelper.userToString(user)}  del sistema de tracking de scores...🥺`,
    },
    profile: {
      success: (user: AnyDroidUser) =>
        `${EmojiHelper.getRandomAmeEmoji()} | perfil de osu!droid de **${user.username}**:`,
    },
    leaderboard: {
      global: (type: string, server: DroidServerName) =>
        `${client.config.emojis.servers[server]} leaderboard global de ${type} de ${getServerDisplayName(server)}:`,
      beatmap: (type: string, server: DroidServerName) =>
        `leaderboard de ${type} de ${client.config.emojis.servers[server]}  ${getServerDisplayName(server)}:`,
      download: 'descargar',
      preview: 'previsualizar',
      ranked_only: 'no puedo mostrar el leaderboard de pp de un mapa no ranked!!!!!!💢💢💢💢',
      empty: 'no hay scores... 🥺',
    },
  };
}
