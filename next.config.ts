import type { NextConfig } from 'next';

const config: NextConfig = {
  // Plain files in out/, for any static host. There is no server to run.
  output: 'export',
  // Set when the site lives under a folder, such as /kabisado on GitHub Pages.
  basePath: process.env.BASE_PATH || '',
};

export default config;
