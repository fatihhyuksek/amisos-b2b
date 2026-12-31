// K-89: Admin > BizimHesap uçları. Yetki sunucuda (AdminGuard).
import { Body, Controller, Get, HttpCode, Inject, Module, Post, Put, UseGuards, UsePipes } from '@nestjs/common';
import { z } from 'zod';
import { AdminGuard, CurrentUser } from '../auth/auth.guards.js';
import { AuthModule } from '../auth/auth.module.js';
import { JsonOnlyGuard } from '../auth/json-only.guard.js';
import type { AuthIdentity } from '../auth/sessions.service.js';
import { createValidationPipe } from '../common/validation.js';
import { BizimhesapService, type BizimhesapSettings } from './bizimhesap.service.js';
import { BIZIMHESAP_FETCH, BizimhesapClient } from './client.js';

const settingsSchema = z.object({
  warehouseIds: z.array(z.string().trim().min(1).max(100)).max(20).transform((a) => [...new Set(a)]),
  autoSync: z.boolean(),
});
const syncSchema = z.object({ confirm: z.boolean().default(false) });
const importSchema = z.object({
  keys: z.array(z.string().min(1).max(64)).min(1, 'En az bir ürün seçin.').max(500, 'Bir seferde en fazla 500 ürün eklenebilir.')
    .transform((a) => [...new Set(a)]),
  groupId: z.uuid('Ürün grubu seçin.'),
});

@Controller('admin/bizimhesap')
@UseGuards(JsonOnlyGuard, AdminGuard)
@UsePipes(createValidationPipe())
export class AdminBizimhesapController {
  constructor(@Inject(BizimhesapService) private readonly service: BizimhesapService) {}

  @Get()
  status() {
    return this.service.status();
  }

  @Put('settings')
  settings(@Body({ schema: settingsSchema }) body: BizimhesapSettings, @CurrentUser() admin: AuthIdentity) {
    return this.service.saveSettings(body, admin.id);
  }

  @Post('check')
  @HttpCode(200)
  check() {
    return this.service.check();
  }

  @Post('missing')
  @HttpCode(200)
  missing() {
    return this.service.missing();
  }

  @Post('import')
  @HttpCode(200)
  import(@Body({ schema: importSchema }) body: { keys: string[]; groupId: string }, @CurrentUser() admin: AuthIdentity) {
    return this.service.importMissing(body, admin.id);
  }

  @Post('sync')
  @HttpCode(200)
  sync(@Body({ schema: syncSchema }) body: { confirm: boolean }, @CurrentUser() admin: AuthIdentity) {
    return this.service.sync({ adminId: admin.id, confirm: body.confirm });
  }
}

@Module({
  imports: [AuthModule],
  controllers: [AdminBizimhesapController],
  providers: [
    BizimhesapService,
    BizimhesapClient,
    { provide: BIZIMHESAP_FETCH, useValue: (...args: Parameters<typeof fetch>) => fetch(...args) },
  ],
})
export class BizimhesapModule {}
