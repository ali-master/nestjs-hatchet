import { Controller, Get } from '@nestjs/common';
import { HealthCheck, HealthCheckService } from '@nestjs/terminus';
import { HatchetHealthIndicator } from '@usex/nestjs-hatchet';
@Controller('health')
export class Health {
  constructor(
    private readonly service: HealthCheckService,
    private readonly hatchet: HatchetHealthIndicator,
  ) {}
  @Get() @HealthCheck() ready() {
    return this.service.check([
      () => this.hatchet.checkConnection(),
      () => this.hatchet.checkWorker('payments'),
    ]);
  }
}
