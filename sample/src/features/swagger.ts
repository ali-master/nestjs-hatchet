import { Controller, Body, Post, HttpCode } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import { ApiHatchetRun } from '@usex/nestjs-hatchet/swagger';
import { HatchetClient } from '@usex/nestjs-hatchet';
class Submit {
  @ApiProperty() id!: string;
}
@Controller('orders')
export class OrdersController {
  constructor(private readonly client: HatchetClient) {}
  @Post()
  @HttpCode(202)
  @ApiHatchetRun('order', Submit)
  async create(@Body() data: Submit) {
    return {
      runId: (
        await this.client.runNoWait('order', { id: data.id })
      ).getWorkflowRunId(),
    };
  }
}
