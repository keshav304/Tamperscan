import { Router, Request, Response } from 'express';

const router = Router();

router.get('/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

router.get('/config', (_req: Request, res: Response) => {
  res.json({
    appName: 'TamperScan',
    version: '1.0.0',
    maxFileSize: 50 * 1024 * 1024, // 50 MB
    maxPageCount: 200,
    supportedProfiles: ['quick', 'standard', 'deep'],
  });
});

export default router;
