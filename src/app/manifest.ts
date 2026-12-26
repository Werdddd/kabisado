import type { MetadataRoute } from 'next';

export const dynamic = 'force-static';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Kabisado',
    short_name: 'Kabisado',
    description: 'A two-player game about how well you really know each other.',
    start_url: './',
    display: 'standalone',
    background_color: '#17492f',
    theme_color: '#ffd23f',
    icons: [{ src: './icon.svg', sizes: 'any', type: 'image/svg+xml' }],
  };
}
