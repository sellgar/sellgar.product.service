import { BadRequestException } from '@nestjs/common';

export interface ImageLocation {
  source: 's3' | 'external';
  path: string;
}

export function validateImageLocation(location: ImageLocation): void {
  if (
    location.source === 's3' &&
    /^(?!.*(?:^|\/)\.{1,2}(?:\/|$))(?:images|files)\/[a-zA-Z0-9_.-]+(?:\/[a-zA-Z0-9_.-]+)*$/.test(location.path)
  )
    return;
  if (location.source === 'external') {
    try {
      const url = new URL(location.path);
      if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) return;
    } catch {}
  }
  throw new BadRequestException('Invalid image source or path');
}
