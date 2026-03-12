import pkg from '../package.json';

export const appConfig = {
  appName: 'TamperScan',
  version: pkg.version,
  maxFileSize: parseInt(process.env.MAX_FILE_SIZE || '', 10) || 50 * 1024 * 1024, // 50 MB
  maxPageCount: parseInt(process.env.MAX_PAGE_COUNT || '', 10) || 200,
  supportedProfiles: ['quick', 'standard', 'deep'] as const,
};
