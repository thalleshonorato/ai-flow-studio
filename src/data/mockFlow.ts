import type { DiffLine, FeatureFlowState, FileChange, GitRepoRelease } from '../types/flow';

function makeLines(raw: string): DiffLine[] {
  let num = 1;
  return raw
    .trimEnd()
    .split('\n')
    .map((line) => {
      if (line.startsWith('+ ')) {
        return { num: num++, type: 'add', content: line.slice(2) };
      }
      if (line.startsWith('- ')) {
        return { num: num, type: 'del', content: line.slice(2) };
      }
      return { num: num++, type: 'context', content: line.replace(/^ {2}/, '') };
    });
}

function file(
  path: string,
  status: FileChange['status'],
  language: string,
  raw: string
): FileChange {
  const lines = makeLines(raw);
  const add = lines.filter((l) => l.type === 'add').length;
  const del = lines.filter((l) => l.type === 'del').length;
  return { path, status, add, del, language, lines };
}

const schemaFiles: FileChange[] = [
  file('prisma/migrations/20261206_pix_charges.sql', 'added', 'sql', `
+ CREATE TABLE pix_charges (
+   id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
+   idempotency_key VARCHAR(64) UNIQUE NOT NULL,
+   merchant_id UUID NOT NULL,
+   amount_cents INT NOT NULL CHECK (amount_cents > 0),
+   status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
+   qr_payload TEXT NOT NULL,
+   expires_at TIMESTAMPTZ NOT NULL,
+   created_at TIMESTAMPTZ DEFAULT now()
+ );
+ CREATE INDEX idx_pix_merchant_status ON pix_charges (merchant_id, status);
`),
  file('prisma/migrations/20261206_pix_outbox.sql', 'added', 'sql', `
+ CREATE TABLE pix_outbox_events (
+   id BIGSERIAL PRIMARY KEY,
+   aggregate_id UUID NOT NULL,
+   event_type VARCHAR(48) NOT NULL,
+   payload JSONB NOT NULL,
+   published_at TIMESTAMPTZ
+ );
+ CREATE INDEX idx_outbox_unpublished ON pix_outbox_events (id) WHERE published_at IS NULL;
`),
  file('prisma/schema.prisma', 'modified', 'prisma', `
  model Order {
    id        String   @id @default(uuid())
+   pixCharge PixCharge?
    createdAt DateTime @default(now())
  }
+ model PixCharge {
+   id             String   @id @default(uuid())
+   idempotencyKey String   @unique
+   amountCents    Int
+   status         PixStatus @default(PENDING)
+ }
`),
  file('src/modules/pix/domain/pix-charge.entity.ts', 'added', 'ts', `
+ export type PixStatus = 'PENDING' | 'PAID' | 'EXPIRED' | 'REFUNDED';
+
+ export class PixCharge {
+   constructor(
+     public readonly id: string,
+     public readonly idempotencyKey: string,
+     public readonly amountCents: number,
+     private _status: PixStatus = 'PENDING',
+   ) {}
+
+   markAsPaid() {
+     if (this._status !== 'PENDING') throw new Error('Transição inválida');
+     this._status = 'PAID';
+   }
+ }
`),
  file('src/modules/pix/domain/pix-status.enum.ts', 'added', 'ts', `
+ export const PIX_TERMINAL_STATES = new Set(['PAID', 'EXPIRED', 'REFUNDED']);
+ export const isTerminalPixStatus = (s: string) => PIX_TERMINAL_STATES.has(s);
`),
  file('src/modules/pix/infra/pix.repository.ts', 'added', 'ts', `
+ export class PrismaPixRepository implements PixRepositoryPort {
+   async findByIdempotencyKey(key: string) {
+     return this.prisma.pixCharge.findUnique({ where: { idempotencyKey: key } });
+   }
+   async save(charge: PixCharge) {
+     return this.prisma.pixCharge.create({ data: PixMapper.toPersistence(charge) });
+   }
+ }
`),
  file('src/modules/pix/infra/pix.mapper.ts', 'added', 'ts', `
+ export const PixMapper = {
+   toPersistence: (c: PixCharge) => ({
+     id: c.id,
+     idempotencyKey: c.idempotencyKey,
+     amountCents: c.amountCents,
+   }),
+ };
`),
  file('src/modules/pix/infra/outbox.repository.ts', 'added', 'ts', `
+ export class OutboxRepository {
+   async append(aggregateId: string, eventType: string, payload: unknown) {
+     await this.db.query('INSERT INTO pix_outbox_events VALUES ($1,$2,$3)', [aggregateId, eventType, payload]);
+   }
+ }
`),
];

const idempotencyFiles: FileChange[] = [
  file('src/modules/pix/domain/create-charge.usecase.ts', 'modified', 'ts', `
  import { Injectable, Logger } from '@nestjs/common';
  import type { PaymentPort } from './payment.port';
  import type { PixRepositoryPort } from '../infra/pix.repository';
  import type { CreateChargeInput, PixQrCode } from './pix.types';
+ import { IdempotencyService } from './idempotency.service';
+ import { pixMetrics } from '../observability/pix.metrics';
  import { PixCharge } from './pix-charge.entity';
  import { randomUUID } from 'crypto';

  @Injectable()
  export class CreatePixChargeUseCase {
    private readonly logger = new Logger(CreatePixChargeUseCase.name);

    constructor(
      private readonly gateway: PaymentPort,
      private readonly repo: PixRepositoryPort,
+     private readonly idempotency: IdempotencyService,
    ) {}

    async execute(key: string, input: CreateChargeInput): Promise<PixQrCode> {
      this.logger.debug(\`Iniciando geração PIX para pedido \${input.orderId}\`);

-     const existing = await this.repo.findByOrderId(input.orderId);
-     if (existing) {
-       return existing.toQrCode();
-     }
-
-     const qr = await this.gateway.createCharge(input);
-     const entity = new PixCharge(randomUUID(), key, input.amountCents);
-     await this.repo.save(entity);
-     return qr;
+     // 1. Garante atomicidade distribuída antes de chamar o provedor externo
+     const replay = await this.idempotency.acquireOrReplay(key);
+     if (replay) {
+       pixMetrics.idempotencyHits.inc();
+       this.logger.log(\`Replay seguro retornado para chave \${key.slice(0, 8)}...\`);
+       return replay;
+     }
+
+     try {
+       // 2. Gera cobrança no gateway externo com timeout de 3s e circuit breaker
+       const qr = await this.gateway.createCharge({
+         orderId: input.orderId,
+         amountCents: input.amountCents,
+         expiresInSeconds: input.expiresInSeconds ?? 900,
+       });
+
+       // 3. Persiste entidade + evento de outbox na mesma transação SQL
+       const entity = new PixCharge(randomUUID(), key, input.amountCents);
+       await this.repo.saveWithOutbox(entity, {
+         eventType: 'pix.charge.created',
+         txid: qr.txid,
+         orderId: input.orderId,
+       });
+
+       // 4. Armazena resultado no Redis (TTL 24h) para replays futuros
+       await this.idempotency.persistResult(key, qr);
+       pixMetrics.chargesCreated.inc();
+       return qr;
+     } catch (error) {
+       await this.idempotency.releaseOnFailure(key);
+       this.logger.error(\`Falha ao gerar PIX para pedido \${input.orderId}\`, error);
+       throw error;
+     }
    }
  }
`),
  file('src/modules/pix/domain/idempotency.service.ts', 'added', 'ts', `
+ import { Injectable, Logger } from '@nestjs/common';
+ import type { RedisClient } from '@/infra/redis/redis.client';
+ import { IdempotencyConflictError } from '../errors/conflict.exception';
+ import { pixMetrics } from '../observability/pix.metrics';
+ import type { PixQrCode } from './pix.types';
+
+ @Injectable()
+ export class IdempotencyService {
+   private readonly logger = new Logger(IdempotencyService.name);
+   private readonly LOCK_TTL_SEC = 86400; // 24 horas
+   private readonly IN_FLIGHT_TTL_SEC = 30;
+
+   constructor(private readonly redis: RedisClient) {}
+
+   private lockKey(key: string): string {
+     return \`idem:lock:\${key}\`;
+   }
+
+   private resultKey(key: string): string {
+     return \`idem:res:\${key}\`;
+   }
+
+   /**
+    * Adquire lock distribuído via Redis SET NX.
+    * Se o lock já existir, devolve o QR Code em cache ou lança 409 se ainda estiver em voo.
+    */
+   async acquireOrReplay(key: string): Promise<PixQrCode | null> {
+     const acquired = await this.redis.set(
+       this.lockKey(key),
+       '1',
+       'NX',
+       'EX',
+       this.IN_FLIGHT_TTL_SEC,
+     );
+
+     if (!acquired) {
+       const cached = await this.redis.get(this.resultKey(key));
+       if (!cached) {
+         pixMetrics.idempotencyConflicts.inc();
+         throw new IdempotencyConflictError(key);
+       }
+       return JSON.parse(cached) as PixQrCode;
+     }
+
+     return null;
+   }
+
+   async persistResult(key: string, result: PixQrCode): Promise<void> {
+     const pipeline = this.redis.pipeline();
+     pipeline.set(this.resultKey(key), JSON.stringify(result), 'EX', this.LOCK_TTL_SEC);
+     pipeline.expire(this.lockKey(key), this.LOCK_TTL_SEC);
+     await pipeline.exec();
+   }
+
+   async releaseOnFailure(key: string): Promise<void> {
+     await this.redis.del(this.lockKey(key));
+     this.logger.warn(\`Lock liberado após falha para chave \${key.slice(0, 8)}...\`);
+   }
+ }
`),
  file('src/modules/pix/domain/idempotency.policy.ts', 'added', 'ts', `
+ import { BadRequestException } from '@nestjs/common';
+
+ export const IDEMPOTENCY_HEADER = 'idempotency-key';
+ export const IDEMPOTENCY_KEY_REGEX = /^[a-zA-Z0-9_-]{16,64}$/;
+
+ export function assertValidIdempotencyKey(key?: string): string {
+   if (!key) {
+     throw new BadRequestException('Header Idempotency-Key é obrigatório');
+   }
+   if (!IDEMPOTENCY_KEY_REGEX.test(key)) {
+     throw new BadRequestException('Idempotency-Key deve conter entre 16 e 64 caracteres alfanuméricos');
+   }
+   return key;
+ }
`),
  file('src/modules/pix/infra/redis-lock.adapter.ts', 'added', 'ts', `
+ import type { RedisClient } from '@/infra/redis/redis.client';
+
+ const RELEASE_IF_OWNER_LUA = \`
+   if redis.call("get", KEYS[1]) == ARGV[1] then
+     return redis.call("del", KEYS[1])
+   else
+     return 0
+   end
+ \`;
+
+ export class RedisLockAdapter {
+   constructor(private readonly redis: RedisClient) {}
+
+   async releaseIfOwner(key: string, token: string): Promise<boolean> {
+     const deleted = await this.redis.eval(RELEASE_IF_OWNER_LUA, 1, key, token);
+     return deleted === 1;
+   }
+ }
`),
  file('src/modules/pix/infra/redis.config.ts', 'modified', 'ts', `
  import type { RedisOptions } from 'ioredis';

  export const redisOptions: RedisOptions = {
    host: process.env.REDIS_HOST ?? '127.0.0.1',
    port: Number(process.env.REDIS_PORT ?? 6379),
    password: process.env.REDIS_PASSWORD,
-   maxRetriesPerRequest: 5,
-   connectTimeout: 5000,
+   maxRetriesPerRequest: 2,
+   connectTimeout: 1500,
+   enableReadyCheck: true,
+   keyPrefix: 'multica:pix:',
    retryStrategy(times) {
      if (times > 3) return null;
      return Math.min(times * 120, 500);
    },
  };
`),
  file('src/modules/pix/http/idempotency.interceptor.ts', 'added', 'ts', `
+ import { Injectable, type CallHandler, type ExecutionContext, type NestInterceptor } from '@nestjs/common';
+ import { assertValidIdempotencyKey, IDEMPOTENCY_HEADER } from '../domain/idempotency.policy';
+
+ @Injectable()
+ export class IdempotencyHeaderInterceptor implements NestInterceptor {
+   intercept(ctx: ExecutionContext, next: CallHandler) {
+     const req = ctx.switchToHttp().getRequest();
+     const rawHeader = req.headers[IDEMPOTENCY_HEADER];
+     req.idempotencyKey = assertValidIdempotencyKey(
+       Array.isArray(rawHeader) ? rawHeader[0] : rawHeader,
+     );
+     return next.handle();
+   }
+ }
`),
  file('src/modules/pix/errors/conflict.exception.ts', 'added', 'ts', `
+ import { DomainError } from '@/shared/errors/domain.error';
+
+ export class IdempotencyConflictError extends DomainError {
+   readonly httpStatus = 409;
+   readonly code = 'PIX_IDEMPOTENCY_IN_FLIGHT';
+
+   constructor(key: string) {
+     super(\`Já existe uma cobrança PIX em andamento para a chave \${key.slice(0, 8)}...\`);
+   }
+ }
`),
  file('src/modules/pix/observability/pix.metrics.ts', 'modified', 'ts', `
  import { counter, histogram } from '@/infra/metrics/prometheus';

  export const pixMetrics = {
    chargesCreated: counter('pix_charges_created_total'),
    gatewayLatencyMs: histogram('pix_gateway_latency_ms'),
+   idempotencyHits: counter('pix_idempotency_replay_total'),
+   idempotencyConflicts: counter('pix_idempotency_conflict_total'),
  };
`),
  file('src/modules/pix/pix.module.ts', 'modified', 'ts', `
  import { Module } from '@nestjs/common';
  import { PixController } from './http/pix.controller';
  import { WebhookController } from './http/webhook.controller';
  import { PixGatewayAdapter } from './infra/gateway.adapter';
  import { CreatePixChargeUseCase } from './domain/create-charge.usecase';
+ import { IdempotencyService } from './domain/idempotency.service';
+ import { RedisLockAdapter } from './infra/redis-lock.adapter';

  @Module({
    controllers: [PixController, WebhookController],
    providers: [
      PixGatewayAdapter,
      CreatePixChargeUseCase,
+     IdempotencyService,
+     RedisLockAdapter,
    ],
    exports: [CreatePixChargeUseCase],
  })
  export class PixModule {}
`),
  file('test/unit/pix/idempotency.service.spec.ts', 'added', 'ts', `
+ import { IdempotencyService } from '@/modules/pix/domain/idempotency.service';
+ import { IdempotencyConflictError } from '@/modules/pix/errors/conflict.exception';
+
+ describe('IdempotencyService', () => {
+   let service: IdempotencyService;
+   let redis: jest.Mocked<RedisClient>;
+
+   beforeEach(() => {
+     redis = createMockRedis();
+     service = new IdempotencyService(redis);
+   });
+
+   it('retorna payload em cache quando lock já existe e resposta foi gravada', async () => {
+     redis.set.mockResolvedValueOnce(null);
+     redis.get.mockResolvedValueOnce(JSON.stringify({ txid: 'pix_123', emv: '000201...' }));
+
+     const res = await service.acquireOrReplay('key-valid-00000001');
+     expect(res?.txid).toBe('pix_123');
+   });
+
+   it('lança 409 quando lock existe mas resposta ainda não foi gravada', async () => {
+     redis.set.mockResolvedValueOnce(null);
+     redis.get.mockResolvedValueOnce(null);
+
+     await expect(service.acquireOrReplay('key-valid-00000001')).rejects.toThrow(
+       IdempotencyConflictError,
+     );
+   });
+ });
`),
  file('test/unit/pix/idempotency.policy.spec.ts', 'added', 'ts', `
+ import { assertValidIdempotencyKey } from '@/modules/pix/domain/idempotency.policy';
+
+ describe('assertValidIdempotencyKey', () => {
+   it('rejeita chaves menores que 16 caracteres', () => {
+     expect(() => assertValidIdempotencyKey('short')).toThrow();
+   });
+
+   it('aceita chave UUID válida', () => {
+     expect(assertValidIdempotencyKey('pix_2026_abc123456789')).toBe('pix_2026_abc123456789');
+   });
+ });
`),
];

const adapterFiles: FileChange[] = [
  file('src/modules/pix/infra/gateway.adapter.ts', 'added', 'ts', `
+ export class PixGatewayAdapter implements PaymentPort {
+   async createCharge(input: ChargeInput): Promise<PixQrCode> {
+     return this.http.post('/pix/cob', input, {
+       timeout: 3000,
+       retry: { attempts: 2, backoffMs: 250 },
+     });
+   }
+ }
`),
  file('src/modules/pix/infra/gateway.circuit-breaker.ts', 'added', 'ts', `
+ export const pixCircuitBreaker = new CircuitBreaker({
+   failureThreshold: 5,
+   resetTimeoutMs: 15000,
+ });
`),
  file('src/modules/pix/infra/gateway.types.ts', 'added', 'ts', `
+ export interface PixQrCode {
+   txid: string;
+   emv: string;
+   expiresAt: string;
+ }
`),
  file('src/modules/pix/infra/gateway.auth.ts', 'added', 'ts', `
+ export async function fetchMtlsToken(certPath: string): Promise<string> {
+   return oauthClient.clientCredentials({ scope: 'cob.write cob.read', certPath });
+ }
`),
  file('src/modules/pix/domain/payment.port.ts', 'added', 'ts', `
+ export interface PaymentPort {
+   createCharge(input: ChargeInput): Promise<PixQrCode>;
+   getChargeStatus(txid: string): Promise<PixStatus>;
+ }
`),
  file('test/unit/pix/gateway.adapter.spec.ts', 'added', 'ts', `
+ it('abre circuit breaker após 5 timeouts consecutivos', async () => {
+   // simula 5 falhas de rede e verifica fallback rápido
+   expect(pixCircuitBreaker.state).toBe('OPEN');
+ });
`),
];

const webhookFiles: FileChange[] = [
  file('src/modules/pix/http/webhook.controller.ts', 'added', 'ts', `
+ @Post('/webhooks/pix')
+ @UseGuards(HmacSignatureGuard)
+ async handle(@Body() evt: PixWebhookDto) {
+   await this.queue.enqueue('pix.paid', { txid: evt.txid, paidAt: evt.horario });
+   return { ack: true };
+ }
`),
  file('src/modules/pix/http/hmac.guard.ts', 'added', 'ts', `
+ export class HmacSignatureGuard implements CanActivate {
+   canActivate(ctx: ExecutionContext): boolean {
+     const req = ctx.switchToHttp().getRequest();
+     const expected = createHmac('sha256', this.secret).update(req.rawBody).digest();
+     const received = Buffer.from(req.headers['x-pix-signature'] ?? '', 'hex');
+     return received.length === expected.length && timingSafeEqual(expected, received);
+   }
+ }
`),
  file('src/modules/pix/workers/pix-paid.consumer.ts', 'added', 'ts', `
+ @Processor('pix.paid')
+ export class PixPaidConsumer {
+   async process(job: Job<{ txid: string }>) {
+     await this.settlementService.confirmPayment(job.data.txid);
+   }
+ }
`),
  file('src/modules/pix/http/webhook.dto.ts', 'added', 'ts', `
+ export const PixWebhookSchema = z.object({
+   txid: z.string().min(20),
+   valor: z.string(),
+   horario: z.string().datetime(),
+ });
`),
  file('test/unit/pix/hmac.guard.spec.ts', 'added', 'ts', `
+ it('rejeita assinatura HMAC adulterada em tempo constante', () => {
+   expect(guard.canActivate(mockInvalidCtx)).toBe(false);
+ });
`),
];

const endpointFiles: FileChange[] = [
  file('src/modules/pix/http/pix.controller.ts', 'added', 'ts', `
+ @Controller('/v1/pix')
+ export class PixController {
+   @Post('/charge')
+   @UseInterceptors(IdempotencyHeaderInterceptor)
+   async create(@Req() req: AuthenticatedReq, @Body(ZodPipe(CreatePixSchema)) dto: CreatePixDto) {
+     return this.createCharge.execute(req.idempotencyKey, dto);
+   }
+ }
`),
  file('src/modules/pix/http/create-pix.dto.ts', 'added', 'ts', `
+ export const CreatePixSchema = z.object({
+   orderId: z.string().uuid(),
+   amountCents: z.number().int().positive().max(50_000_00),
+   expiresInSeconds: z.number().int().min(300).max(3600).default(900),
+ });
`),
  file('docs/openapi/pix-v1.yaml', 'modified', 'yaml', `
  paths:
+   /v1/pix/charge:
+     post:
+       summary: Cria cobrança PIX idempotente
+       parameters:
+         - name: Idempotency-Key
+           in: header
+           required: true
`),
  file('src/app.module.ts', 'modified', 'ts', `
  @Module({
    imports: [
      OrdersModule,
+     PixModule,
    ],
  })
  export class AppModule {}
`),
];

const e2eFiles: FileChange[] = [
  file('test/e2e/pix-concurrency.e2e-spec.ts', 'added', 'ts', `
+ it('retorna mesma cobrança em 5 chamadas simultâneas', async () => {
+   const res = await Promise.all(
+     Array.from({ length: 5 }, () =>
+       request(app).post('/v1/pix/charge').set('idempotency-key', KEY).send(PAYLOAD)
+     )
+   );
+   expect(new Set(res.map(r => r.body.txid)).size).toBe(1);
+ });
`),
  file('test/e2e/pix-webhook-flow.e2e-spec.ts', 'added', 'ts', `
+ it('atualiza pedido para PAID após webhook HMAC válido', async () => {
+   const sig = signHmac(WEBHOOK_BODY);
+   await request(app).post('/webhooks/pix').set('x-pix-signature', sig).send(WEBHOOK_BODY).expect(200);
+   await waitFor(() => expect(getOrderStatus(ORDER_ID)).resolves.toBe('PAID'));
+ });
`),
  file('test/fixtures/pix.containers.ts', 'added', 'ts', `
+ export async function startTestInfra() {
+   const pg = await new PostgreSqlContainer().start();
+   const redis = await new GenericContainer('redis:7-alpine').withExposedPorts(6379).start();
+   return { pg, redis };
+ }
`),
];

const reviewFiles: FileChange[] = [
  file('.multica/review-report.json', 'added', 'json', `
+ {
+   "verdict": "APPROVED_FOR_PR",
+   "score": 98,
+   "filesAudited": 37,
+   "specCompliance": "6/6",
+   "securityFindings": 0,
+   "recommendation": "Pronto para merge após 1 aprovação humana."
+ }
`),
];

const gitPushFiles: FileChange[] = [
  file('.git/COMMIT_EDITMSG', 'added', 'text', `
+ feat(pix): implement async PIX checkout with distributed idempotency
+
+ - Add PostgreSQL migrations for pix_charges and transactional outbox
+ - Implement PaymentPort adapter with mTLS, 3s timeout and circuit breaker
+ - Add HMAC-SHA256 webhook verification with async worker dispatch
+ - Enforce Redis SET NX distributed lock with 24h replay cache
+ - Expose POST /v1/pix/charge with Zod schema validation & OpenAPI sync
+ - Verify 5x concurrent requests via Testcontainers (26/26 tests green)
+
+ Reviewed-by: Reviewer-AI (Score 98/100)
+ Refs: FEAT-142
`),
  file('.multica/git-push.log', 'added', 'text', `
+ $ git add -A
+ $ git commit -S -m "feat(pix): implement async PIX checkout with distributed idempotency"
+ [feat/142-pix-async a7f3c91] feat(pix): implement async PIX checkout with distributed idempotency
+  38 files changed, 482 insertions(+), 14 deletions(-)
+
+ $ git push -u origin feat/142-pix-async
+ Enumerating objects: 54, done.
+ Writing objects: 100% (46/46), 19.42 KiB | 6.47 MiB/s, done.
+ remote: Create a pull request for 'feat/142-pix-async' on GitHub:
+ remote:   https://github.com/multica/payments-api/pull/482
+ To github.com:multica/payments-api.git
+  * [new branch]      feat/142-pix-async -> feat/142-pix-async
+
+ $ gh pr create --fill --label "feat,pix,agent-verified"
+ ✓ PR #482 aberto e pipeline de CI disparado
`),
];

function repoFile(
  path: string,
  status: FileChange['status'],
  language: string,
  raw: string,
  addOverride?: number,
  delOverride?: number
) {
  const lines = makeLines(raw);
  const add = addOverride ?? lines.filter((l) => l.type === 'add').length;
  const del = delOverride ?? lines.filter((l) => l.type === 'del').length;
  return { path, status, add, del, selected: true, language, lines };
}

function fromChange(change: FileChange) {
  return {
    path: change.path,
    status: change.status,
    add: change.add,
    del: change.del,
    selected: true,
    language: change.language,
    lines: change.lines,
  };
}

const multiRepoReleases: GitRepoRelease[] = [
  {
    id: 'repo-payments-api',
    repoName: 'payments-api',
    org: 'multica',
    branch: 'feat/142-pix-async',
    baseBranch: 'develop',
    included: true,
    commitMessage:
      'feat(pix): implement async PIX checkout with distributed idempotency\n\n- Add pix_charges and pix_outbox_events migrations\n- Enforce Redis SET NX distributed lock (24h replay cache)\n- Validate HMAC-SHA256 webhook signature and dispatch async worker\n- Add Testcontainers concurrency suite (26/26 tests green)\n\nRefs: FEAT-142',
    openPr: true,
    draftPr: false,
    prTitle: 'feat(pix): Checkout PIX Assíncrono + Idempotência (FEAT-142)',
    prNumber: 482,
    reviewers: ['@marina-lead', '@sec-payments'],
    labels: ['feat', 'pix', 'agent-verified'],
    status: 'pending',
    commitHash: 'a7f3c91',
    files: [
      fromChange(schemaFiles[0]),
      fromChange(schemaFiles[1]),
      fromChange(schemaFiles[2]),
      fromChange(idempotencyFiles[0]),
      fromChange(idempotencyFiles[1]),
      fromChange(adapterFiles[0]),
      fromChange(webhookFiles[0]),
      fromChange(endpointFiles[0]),
      fromChange(e2eFiles[0]),
    ],
  },
  {
    id: 'repo-checkout-web',
    repoName: 'checkout-web',
    org: 'multica',
    branch: 'feat/142-pix-async',
    baseBranch: 'develop',
    included: true,
    commitMessage:
      'feat(checkout): add PIX QR Code polling and idempotency-key header\n\n- Generate stable UUIDv4 Idempotency-Key per checkout attempt\n- Render copy-and-paste PIX QR Code with 15m countdown timer\n- Subscribe to payment status updates with graceful retry\n\nRefs: FEAT-142',
    openPr: true,
    draftPr: false,
    prTitle: 'feat(checkout): Tela QR Code PIX + header Idempotency-Key (FEAT-142)',
    prNumber: 119,
    reviewers: ['@lucas-frontend'],
    labels: ['feat', 'checkout-ui', 'agent-verified'],
    status: 'pending',
    commitHash: 'd4e8b20',
    files: [
      repoFile(
        'src/features/checkout/api/createPixCharge.ts',
        'added',
        'ts',
        `
+ import { httpClient } from '@/lib/http';
+
+ export interface CreatePixChargePayload {
+   orderId: string;
+   amountCents: number;
+   idempotencyKey: string;
+ }
+
+ export async function createPixCharge(payload: CreatePixChargePayload) {
+   const { data } = await httpClient.post('/v1/pix/charge', {
+     orderId: payload.orderId,
+     amountCents: payload.amountCents,
+   }, {
+     headers: { 'Idempotency-Key': payload.idempotencyKey },
+   });
+   return data as { txid: string; qrCode: string; expiresAt: string };
+ }
`,
        34,
        0
      ),
      repoFile(
        'src/features/checkout/components/PixQrModal.tsx',
        'added',
        'tsx',
        `
+ import { Copy, Check, Clock } from 'lucide-react';
+ import { usePixPolling } from '../hooks/usePixPolling';
+
+ export function PixQrModal({ txid, qrCode, onPaid }: PixQrModalProps) {
+   const { status, remainingSec } = usePixPolling(txid, { onPaid });
+   return (
+     <div className="rounded-2xl border p-6 space-y-4">
+       <h3>Pague com PIX · Expira em {Math.ceil(remainingSec / 60)} min</h3>
+       <code className="block truncate">{qrCode}</code>
+       <span>Status: {status}</span>
+     </div>
+   );
+ }
`,
        78,
        0
      ),
      repoFile(
        'src/features/checkout/hooks/usePixPolling.ts',
        'added',
        'ts',
        `
+ import { useEffect, useState } from 'react';
+ import { getPixStatus } from '../api/getPixStatus';
+
+ export function usePixPolling(txid: string, opts: { onPaid: () => void }) {
+   const [status, setStatus] = useState<'PENDING' | 'PAID' | 'EXPIRED'>('PENDING');
+   useEffect(() => {
+     const timer = setInterval(async () => {
+       const res = await getPixStatus(txid);
+       setStatus(res.status);
+       if (res.status === 'PAID') opts.onPaid();
+     }, 2500);
+     return () => clearInterval(timer);
+   }, [txid]);
+   return { status, remainingSec: 900 };
+ }
`,
        41,
        0
      ),
      repoFile(
        'src/features/checkout/CheckoutPage.tsx',
        'modified',
        'tsx',
        `
  export function CheckoutPage({ order }: Props) {
-   const [method, setMethod] = useState<'card'>('card');
+   const [method, setMethod] = useState<'card' | 'pix'>('pix');
+   const [idempotencyKey] = useState(() => crypto.randomUUID());
+
+   async function handlePayWithPix() {
+     return createPixCharge({ orderId: order.id, amountCents: order.total, idempotencyKey });
+   }
`,
        19,
        4
      ),
      repoFile(
        'src/features/checkout/__tests__/PixQrModal.spec.tsx',
        'added',
        'tsx',
        `
+ it('dispara callback onPaid assim que o polling confirma pagamento PIX', async () => {
+   const onPaid = vi.fn();
+   render(<PixQrModal txid="tx-142" qrCode="000201..." onPaid={onPaid} />);
+   await waitFor(() => expect(onPaid).toHaveBeenCalledTimes(1));
+ });
`,
        32,
        0
      ),
    ],
  },
  {
    id: 'repo-infra-contracts',
    repoName: 'infra-contracts',
    org: 'multica',
    branch: 'feat/142-pix-async',
    baseBranch: 'develop',
    included: true,
    commitMessage:
      'chore(contracts): publish OpenAPI v1/pix/charge schema and webhook secret\n\n- Sync OpenAPI 3.1 contract for POST /v1/pix/charge\n- Provision Redis TTL alert & HMAC webhook secret reference\n\nRefs: FEAT-142',
    openPr: true,
    draftPr: true,
    prTitle: 'chore(contracts): OpenAPI /v1/pix + alertas Redis/HMAC (FEAT-142)',
    prNumber: 74,
    reviewers: ['@sre-platform'],
    labels: ['contracts', 'infra', 'pix'],
    status: 'pending',
    commitHash: '91c2f04',
    files: [
      repoFile(
        'openapi/payments-v1.yaml',
        'modified',
        'yaml',
        `
  paths:
+   /v1/pix/charge:
+     post:
+       summary: Cria cobrança PIX assíncrona com idempotência
+       parameters:
+         - name: Idempotency-Key
+           in: header
+           required: true
+           schema:
+             type: string
+             format: uuid
+       responses:
+         '201':
+           description: QR Code PIX gerado com sucesso
+         '409':
+           description: Requisição duplicada ainda em processamento
`,
        46,
        2
      ),
      repoFile(
        'terraform/modules/pix-webhook/secrets.tf',
        'added',
        'yaml',
        `
+ resource "aws_secretsmanager_secret" "pix_webhook_hmac" {
+   name        = "multica/payments/pix-webhook-hmac-secret"
+   description = "Chave HMAC-SHA256 para validação de webhooks PIX"
+ }
`,
        18,
        0
      ),
      repoFile(
        'alerts/redis-idempotency.rules.yaml',
        'added',
        'yaml',
        `
+ - alert: PixIdempotencyConflictSpike
+   expr: rate(pix_idempotency_conflicts_total[5m]) > 10
+   for: 3m
+   labels:
+     severity: warning
+     service: payments-api
`,
        24,
        0
      ),
    ],
  },
];

function sumDiff(files: FileChange[]) {
  return files.reduce(
    (acc, f) => ({ add: acc.add + f.add, del: acc.del + f.del }),
    { add: 0, del: 0 }
  );
}

export const initialFlowState: FeatureFlowState = {
  featureId: 'FEAT-142',
  title: 'Checkout PIX Assíncrono',
  specPath: 'specs/feature.md',
  branch: 'feat/142-pix-async',
  runtime: 'multica-runtime-02 · Claude Code',
  stage: 'codificacao',
  nodes: [
    {
      id: 'schema',
      stepNumber: '01',
      title: 'Schema & Migration',
      layer: 'db',
      status: 'done',
      dependsOn: [],
      position: { x: 40, y: 60 },
      approach: ['PostgreSQL', 'Outbox Pattern', 'Unique Index'],
      summary: 'Tabelas pix_charges e pix_outbox_events com constraint única em idempotency_key e repositórios isolados.',
      files: schemaFiles.map((f) => f.path),
      fileChanges: schemaFiles,
      diff: sumDiff(schemaFiles),
      tests: { passed: 4, total: 4 },
      language: 'sql',
      duration: '18s',
      agent: 'Coder-DB',
      snippet: schemaFiles[0].lines.map((l) => l.content).join('\n'),
    },
    {
      id: 'adapter',
      stepNumber: '02',
      title: 'Gateway PIX Adapter',
      layer: 'adapter',
      status: 'done',
      dependsOn: [],
      position: { x: 40, y: 240 },
      approach: ['Port & Adapter', 'Timeout 3s', 'Circuit Breaker'],
      summary: 'Isola o provedor externo atrás de PaymentPort com mTLS, timeout explícito e circuit breaker.',
      files: adapterFiles.map((f) => f.path),
      fileChanges: adapterFiles,
      diff: sumDiff(adapterFiles),
      tests: { passed: 5, total: 5 },
      language: 'ts',
      duration: '34s',
      agent: 'Coder-Core',
      snippet: adapterFiles[0].lines.map((l) => l.content).join('\n'),
    },
    {
      id: 'webhook',
      stepNumber: '03',
      title: 'Webhook Handler',
      layer: 'api',
      status: 'done',
      dependsOn: ['schema'],
      position: { x: 310, y: 60 },
      approach: ['HMAC-SHA256', 'Async Queue', 'Fast Ack'],
      summary: 'Valida assinatura HMAC em tempo constante na borda e publica evento pix.paid no worker.',
      files: webhookFiles.map((f) => f.path),
      fileChanges: webhookFiles,
      diff: sumDiff(webhookFiles),
      tests: { passed: 4, total: 4 },
      language: 'ts',
      duration: '29s',
      agent: 'Coder-API',
      snippet: webhookFiles[0].lines.map((l) => l.content).join('\n'),
    },
    {
      id: 'idempotency',
      stepNumber: '04',
      title: 'Service Idempotência',
      layer: 'domain',
      status: 'in_progress',
      dependsOn: ['schema', 'adapter'],
      position: { x: 310, y: 240 },
      approach: ['Redis SET NX', 'Lua Release', 'TTL 24h'],
      summary: '11 arquivos tocados: lock distribuído em Redis, interceptor de header, métricas e testes de concorrência.',
      files: idempotencyFiles.map((f) => f.path),
      fileChanges: idempotencyFiles,
      diff: sumDiff(idempotencyFiles),
      tests: { passed: 3, total: 6 },
      language: 'ts',
      duration: '41s...',
      agent: 'Coder-Core',
      snippet: idempotencyFiles[0].lines.map((l) => l.content).join('\n'),
    },
    {
      id: 'endpoint',
      stepNumber: '05',
      title: 'Endpoint /v1/pix',
      layer: 'api',
      status: 'pending',
      dependsOn: ['webhook', 'idempotency'],
      position: { x: 580, y: 60 },
      approach: ['Zod Schema', 'Header Guard', 'OpenAPI Sync'],
      summary: 'Expõe POST /v1/pix/charge com validação Zod, interceptor de idempotência e spec OpenAPI atualizada.',
      files: endpointFiles.map((f) => f.path),
      fileChanges: endpointFiles,
      diff: sumDiff(endpointFiles),
      tests: { passed: 0, total: 3 },
      language: 'ts',
      duration: '—',
      agent: 'Coder-API',
      snippet: endpointFiles[0].lines.map((l) => l.content).join('\n'),
    },
    {
      id: 'e2e',
      stepNumber: '06',
      title: 'Testes Integração',
      layer: 'test',
      status: 'pending',
      dependsOn: ['endpoint'],
      position: { x: 580, y: 240 },
      approach: ['Testcontainers', 'Concorrência 5x', 'Mock Webhook'],
      summary: 'Sobe Postgres + Redis reais via Testcontainers validando 5 requisições paralelas e webhook.',
      files: e2eFiles.map((f) => f.path),
      fileChanges: e2eFiles,
      diff: sumDiff(e2eFiles),
      tests: { passed: 0, total: 4 },
      language: 'ts',
      duration: '—',
      agent: 'QA-Agent',
      snippet: e2eFiles[0].lines.map((l) => l.content).join('\n'),
    },
    {
      id: 'agentic-review',
      stepNumber: 'REV',
      title: 'Revisão Agêntica',
      layer: 'review',
      status: 'pending',
      dependsOn: ['endpoint', 'e2e'],
      position: { x: 855, y: 150 },
      approach: ['Spec Diff', 'Security Scan', 'Clean Arch', 'Auto PR'],
      summary: 'Portão final autônomo: audita todos os 37 arquivos modificados contra feature.md antes do PR.',
      files: reviewFiles.map((f) => f.path),
      fileChanges: reviewFiles,
      diff: { add: 0, del: 0 },
      tests: { passed: 0, total: 4 },
      language: 'json',
      duration: '—',
      agent: 'Reviewer-AI',
      reviewScore: 98,
      reviewChecks: [
        {
          id: 'chk-spec',
          label: 'Aderência à feature.md',
          category: 'spec',
          status: 'pending',
          detail: '6/6 requisitos funcionais e 37 arquivos mapeados no diff',
          metric: '100%',
        },
        {
          id: 'chk-sec',
          label: 'Segurança & Assinatura',
          category: 'security',
          status: 'pending',
          detail: 'HMAC timingSafeEqual validado, Lua script seguro, Zod na borda',
          metric: '0 falhas',
        },
        {
          id: 'chk-arch',
          label: 'Arquitetura & Desacoplamento',
          category: 'architecture',
          status: 'pending',
          detail: 'Domínio puro sem dependência direta de Prisma ou HTTP',
          metric: 'A+',
        },
        {
          id: 'chk-tests',
          label: 'Cobertura & Concorrência',
          category: 'tests',
          status: 'pending',
          detail: '26/26 testes verdes incluindo race condition em Redis',
          metric: '94% cov',
        },
      ],
      snippet: reviewFiles[0].lines.map((l) => l.content).join('\n'),
    },
    {
      id: 'git-push',
      stepNumber: 'GIT',
      title: 'Commit & Push',
      layer: 'git',
      status: 'pending',
      dependsOn: ['agentic-review'],
      position: { x: 1125, y: 150 },
      approach: ['3 Repos', 'Validar & Commitar', '3 PRs'],
      summary: 'Valide os arquivos alterados em 3 repositórios (payments-api, checkout-web, infra-contracts), revise os textos de commit e confirme o push + abertura dos PRs.',
      files: gitPushFiles.map((f) => f.path),
      fileChanges: gitPushFiles,
      diff: { add: 576, del: 15 },
      tests: { passed: 0, total: 3 },
      language: 'text',
      duration: '—',
      agent: 'Git-Bot',
      repoReleases: multiRepoReleases,
      snippet: gitPushFiles[1].lines.map((l) => l.content).join('\n'),
    },
  ],
};
