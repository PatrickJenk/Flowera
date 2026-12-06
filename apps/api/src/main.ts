import { Logger } from '@nestjs/common';
import { createApp } from './app.factory.js';
import { loadConfig } from './config.js';

const config = loadConfig();
const app = await createApp(config);
await app.listen(config.port, config.host);
const logger = new Logger('Bootstrap');
logger.log(`Flowera API auf http://${config.host}:${config.port}/api/v1 (${config.env})`);
if (config.devAuth) logger.warn('Lokaler Test-Login aktiv (FLOWERA_DEV_AUTH). Nicht für Produktion.');
