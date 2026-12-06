import 'reflect-metadata';
import { type INestApplication, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import { csrfOriginCheck } from './common/csrf.js';
import { requestContextMiddleware } from './common/request-context.js';
import type { AppConfig } from './config.js';

export async function createApp(config: AppConfig, options: { logger?: false } = {}): Promise<INestApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule.forConfig(config), {
    logger: options.logger === false ? false : ['error', 'warn', 'log'],
    bodyParser: false,
  });
  app.set('trust proxy', config.trustProxy);
  app.disable('x-powered-by');
  app.use(requestContextMiddleware);
  app.use(helmet());
  app.use(cookieParser());
  app.useBodyParser('json', { limit: '256kb' });
  // Bild-Uploads (Logo) als Rohdaten; Typ und Grösse prüft der Service anhand der Dateisignatur.
  app.useBodyParser('raw', { type: ['image/png', 'image/jpeg', 'image/webp', 'application/octet-stream'], limit: '1mb' });
  app.use(csrfOriginCheck(config.webOrigin));
  app.setGlobalPrefix('api/v1');
  app.enableShutdownHooks();

  if (config.env !== 'production') {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('Flowera Platform API')
        .setDescription('REST API der Flowera Plattform. Authentifizierung über Session-Cookie.')
        .setVersion('0.1.0')
        .addCookieAuth('flowera_session')
        .build(),
    );
    SwaggerModule.setup('api/docs', app, document, { jsonDocumentUrl: 'api/docs/openapi.json' });
    new Logger('Bootstrap').log('OpenAPI unter /api/docs');
  }
  return app;
}
