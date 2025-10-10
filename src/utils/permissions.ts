import { User, GuildMember } from 'discord.js';

export const isBotOwner = (user: User): boolean =>
  user.id === process.env.DISCORD_OWNER_ID;

export const hasRole = (member: GuildMember, roleId: string): boolean =>
  member.roles.cache.has(roleId);
