import { Controller, UseFilters, Post } from '@nestjs/common';
import {
  HatchetClient,
  HatchetExceptionFilter,
  HatchetRequestError,
} from '@usex/nestjs-hatchet';
@Controller('jobs')
@UseFilters(HatchetExceptionFilter)
export class Jobs {
  constructor(private readonly client: HatchetClient) {}
  @Post() async submit() {
    try {
      return (await this.client.runNoWait('sync', {})).getWorkflowRunId();
    } catch (error) {
      throw new HatchetRequestError(error);
    }
  }
}
