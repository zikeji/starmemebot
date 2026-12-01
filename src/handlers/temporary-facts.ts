import { ApplicationCommandOptionType, MessageFlags, PermissionFlagsBits, type ChatInputCommandInteraction } from 'discord.js';
import { Discord, Slash, SlashGroup, SlashOption } from 'discordx';
import {
  addTemporaryFact,
  currentTemporaryFacts,
  DEFAULT_HOURS,
  MAX_FACT_LENGTH,
  MAX_HOURS,
  parseKeywords,
  removeTemporaryFact,
  type TemporaryFact,
} from '../corrections/temporary-facts.js';
import { createLogger } from '../logger.js';

const log = createLogger('temporary-facts');

function describe(f: TemporaryFact): string {
  const keywords = f.keywords.length ? ` (also triggers on: ${f.keywords.join(', ')})` : '';
  return `**${f.id}**, until <t:${Math.floor(Date.parse(f.expiresAt) / 1000)}:f>, set by <@${f.setBy}>${keywords}\n> ${f.text}`;
}

@Discord()
@SlashGroup({
  name: 'temporary-facts',
  description: 'Short-lived facts Rebecca uses on top of her built-in ones',
  defaultMemberPermissions: PermissionFlagsBits.Administrator,
  dmPermission: false,
})
@SlashGroup('temporary-facts')
export class TemporaryFactsCommand {
  @Slash({ name: 'set', description: 'Add a temporary fact, for example an outage notice' })
  async set(
    @SlashOption({
      name: 'fact',
      description: `What Rebecca should know, in one or two plain sentences (max ${MAX_FACT_LENGTH} characters)`,
      type: ApplicationCommandOptionType.String,
      required: true,
      maxLength: MAX_FACT_LENGTH,
    })
    text: string,
    @SlashOption({
      name: 'hours',
      description: `How long it stays active (default ${DEFAULT_HOURS}, max ${MAX_HOURS})`,
      type: ApplicationCommandOptionType.Integer,
      required: false,
      minValue: 1,
      maxValue: MAX_HOURS,
    })
    hours: number | undefined,
    @SlashOption({
      name: 'keywords',
      description: 'Comma-separated words that should also make her check messages, like "github, down"',
      type: ApplicationCommandOptionType.String,
      required: false,
    })
    keywords: string | undefined,
    interaction: ChatInputCommandInteraction,
  ): Promise<void> {
    const result = await addTemporaryFact({ text, hours, keywords: parseKeywords(keywords), setBy: interaction.user.id }).catch((err) => {
      log.error({ err }, 'Failed to save temporary fact');
      return 'Saving failed (storage error).';
    });
    if (typeof result === 'string') {
      await interaction.reply({ content: result, flags: MessageFlags.Ephemeral });
      return;
    }
    log.info({ id: result.id, by: interaction.user.id, expiresAt: result.expiresAt }, 'Temporary fact set');
    await interaction.reply({ content: `Added.\n${describe(result)}`, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
  }

  @Slash({ name: 'list', description: 'Show the active temporary facts' })
  async list(interaction: ChatInputCommandInteraction): Promise<void> {
    const facts = currentTemporaryFacts();
    const content = facts.length ? facts.map(describe).join('\n\n') : 'No temporary facts are active.';
    await interaction.reply({ content, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
  }

  @Slash({ name: 'unset', description: 'Remove a temporary fact before it expires' })
  async unset(
    @SlashOption({
      name: 'id',
      description: 'The fact id from /temporary-facts list, like T3, or "all"',
      type: ApplicationCommandOptionType.String,
      required: true,
    })
    id: string,
    interaction: ChatInputCommandInteraction,
  ): Promise<void> {
    const removed = await removeTemporaryFact(id).catch((err) => {
      log.error({ err }, 'Failed to remove temporary fact');
      return null;
    });
    if (removed === null) {
      await interaction.reply({ content: 'Removing failed (storage error).', flags: MessageFlags.Ephemeral });
      return;
    }
    log.info({ ids: removed.map((f) => f.id), by: interaction.user.id }, 'Temporary facts removed');
    const content = removed.length ? `Removed ${removed.map((f) => f.id).join(', ')}.` : `No active fact matches "${id}".`;
    await interaction.reply({ content, flags: MessageFlags.Ephemeral });
  }
}
