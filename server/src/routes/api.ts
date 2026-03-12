import { Router, Request, Response } from 'express';
import { appConfig } from '../config';

const router = Router();

router.get('/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

router.get('/config', (_req: Request, res: Response) => {
  res.json(appConfig);
});

export default router;
