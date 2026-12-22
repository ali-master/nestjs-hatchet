import { UsePipes, ValidationPipe } from '@nestjs/common';
import { IsInt, Min } from 'class-validator';
import { StandaloneTask } from '@usex/nestjs-hatchet';
export class Line {
  @IsInt() @Min(1) quantity!: number;
}
/** Validate input before application code. */
export class Basket {
  @UsePipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  )
  @StandaloneTask({ name: 'add-item' })
  add(input: Line) {
    return { count: input.quantity };
  }
}
