import { startHatchetContainer } from '@usex/nestjs-hatchet/testing';
import { HatchetModule } from '@usex/nestjs-hatchet';
/** Keep the containers alive until the test callback returns. */
export async function isolated(
  test: (root: ReturnType<typeof HatchetModule.forRoot>) => Promise<void>,
) {
  const { config, stop } = await startHatchetContainer();
  try {
    await test(HatchetModule.forRoot({ config }));
  } finally {
    await stop();
  }
}
