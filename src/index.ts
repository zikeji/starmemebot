import { Client } from 'discordx';
import { DiscordAPIError, Events, IntentsBitField } from 'discord.js';
import { loadConfig } from './config.js';
import { root as log } from './logger.js';
import './handlers/reactions.js';
import './handlers/interactions.js';
import './handlers/summarize.js';
import './handlers/corrections.js';
import './handlers/self-learning.js';
import './handlers/temporary-facts.js';
import './handlers/reports.js';
import { loadTemporaryFacts } from './corrections/temporary-facts.js';

const config = loadConfig();

loadTemporaryFacts().catch((err) => log.error({ err }, 'Failed to load temporary facts'));

const client = new Client({
  intents: [
    IntentsBitField.Flags.Guilds,
    IntentsBitField.Flags.GuildMessages,
    IntentsBitField.Flags.MessageContent,
  ],
  silent: true,
});

client.login(config.token).catch((err) => {
  log.fatal({ err }, 'Login failed');
  process.exit(1);
});

client.once(Events.ClientReady, async () => {
  try {
    await client.initApplicationCommands();
    log.info('Application commands initialized');
  } catch (err) {
    log.error({ err }, 'Failed to initialize application commands');
  }
});

function shutdown() {
  log.info('Shutting down...');
  client.destroy();
  process.exit(0);
}

process.on('unhandledRejection', (err) => {
  if (err instanceof DiscordAPIError) {
    log.error({ err }, 'Unhandled DiscordAPIError (non-fatal)');
    return;
  }
  log.fatal({ err }, 'Unhandled rejection');
  shutdown();
});

process.on('uncaughtException', (err) => {
  log.fatal({ err }, 'Uncaught exception');
  shutdown();
});

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
