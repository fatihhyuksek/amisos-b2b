import { Global, Module } from '@nestjs/common';
import { MAIL_SERVICE, type MailService } from './mail.service.js';
import { MailRouter, SMTP_TRANSPORT_FACTORY } from './mail-router.js';
import { createSmtpTransport } from './smtp-mail.service.js';

@Global()
@Module({
  providers: [
    MailRouter,
    { provide: SMTP_TRANSPORT_FACTORY, useValue: createSmtpTransport },
    { provide: MAIL_SERVICE, inject: [MailRouter], useFactory: (router: MailRouter): MailService => router.service() },
  ],
  exports: [MAIL_SERVICE, MailRouter],
})
export class MailModule {}
