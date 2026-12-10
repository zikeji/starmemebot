import { Client, Discord, On } from 'discordx';
import { Events, type Message } from 'discord.js';
import { createLogger } from '../logger.js';
import { observeReportMessage } from '../reports/watcher.js';

const log = createLogger('route-details');

@Discord()
export class ReportWatcher {
  @On({ event: Events.MessageCreate })
  async onMessage([message]: [Message], client: Client): Promise<void> {
    await observeReportMessage(message, client).catch((err) => log.error({ err }, 'Report watcher failed'));
  }
}
